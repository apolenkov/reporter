import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  type PendingStage,
  type PersistedRecordIdentity,
  type PersistedStageRecords,
  settlePendingChoices,
} from "./lead-form/draft/draft-stage-settlement";
import { applyDraftPatch, type DraftPatch } from "./lead-form/draft/lead-form-draft-patch";
import {
  applyCreatedRecordPatch,
  type CreatedRecordPatch,
} from "./lead-form/draft/lead-form-draft-record";

// One record's stage choice made in this draft: the draft row it belongs to,
// the record's parent, and the stages the lead left selected.
export interface SavedStageSelection {
  // The draft row identity. A choice is confirmed only by the save of this
  // exact record, never by another record of the same Product.
  readonly recordId: string;
  readonly productId: string | null | undefined;
  readonly stageNames: readonly string[];
}

// Per-draft memory of the last stage a record save persisted, so the next
// create opens on the same product stage. Seen from the UI as a convenience
// default only: it never overrides a stored selection, an explicit prefill, or
// stage ownership, and it only ever reflects what the server accepted.
export interface DraftStageMemory {
  // Remembered stage for the product, as confirmed by the server. A local
  // choice that has not persisted is never recalled.
  recall(productId: string | null | undefined): string | undefined;
  // Records stage selections accepted into the local draft. Only a single
  // selected stage is remembered; a deliberate multi-select leaves the previous
  // singleton in place.
  stageChangedSelections(selections: readonly SavedStageSelection[]): void;
  // Promotes locally saved singletons the server has now persisted for the very
  // rows that carried them. `identities` maps this save's draft rows to its
  // server rows; a created row additionally matches the section by that id.
  confirmPersisted(
    section: PersistedStageRecords,
    identities?: readonly PersistedRecordIdentity[],
  ): void;
}

function singletonOf(selection: SavedStageSelection): {
  readonly recordId: string;
  readonly productId: string;
  readonly stageName: string;
} | null {
  const { recordId, productId, stageNames } = selection;
  if (recordId === "") return null;
  if (productId === null || productId === undefined || productId === "") return null;
  if (stageNames.length !== 1) return null;
  const [stageName] = stageNames;
  return stageName === undefined ? null : { recordId, productId, stageName };
}

function sameStageSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((stage) => right.includes(stage));
}

function rememberSelection(
  pending: Map<string, PendingStage>,
  selection: SavedStageSelection,
): void {
  const singleton = singletonOf(selection);
  if (singleton === null) {
    // The row's latest choice cannot be remembered (several, no, or
    // product-less stages), and an in-flight save of the previous
    // singleton must not confirm a choice the lead has abandoned.
    pending.delete(selection.recordId);
    return;
  }
  // The latest choice for that row is the one a save can confirm.
  pending.set(singleton.recordId, {
    productId: singleton.productId,
    stageName: singleton.stageName,
  });
}

function applySettlement(
  settlement: ReturnType<typeof settlePendingChoices>,
  persisted: Map<string, string>,
  pending: Map<string, PendingStage>,
): void {
  for (const { recordId, stage } of settlement.confirmed) {
    persisted.set(stage.productId, stage.stageName);
    pending.delete(recordId);
  }
  for (const recordId of settlement.dropped) pending.delete(recordId);
  // The settlement keeps the three groups disjoint, so a re-keyed choice is
  // always still pending and travels with the re-key.
  for (const { from, to, stage } of settlement.rekeyed) {
    pending.delete(from);
    pending.set(to, stage);
  }
}

export function createDraftStageMemory(): DraftStageMemory {
  const persisted = new Map<string, string>();
  // Keyed by the draft row, so an unrelated record's save cannot confirm it.
  const pending = new Map<string, PendingStage>();
  return {
    recall(productId) {
      if (productId === null || productId === undefined || productId === "") return undefined;
      return persisted.get(productId);
    },
    stageChangedSelections(selections) {
      for (const selection of selections) rememberSelection(pending, selection);
    },
    confirmPersisted(section, identities = []) {
      if (pending.size === 0) return;
      const settlement = settlePendingChoices(
        section,
        pending,
        new Map(identities.map((identity) => [identity.clientId, identity.serverId])),
      );
      applySettlement(settlement, persisted, pending);
    },
  };
}

const productIdOfItem = (item: ReportSectionReadModel["items"][number]): string | null =>
  item.projectId ?? null;
const productIdOfRisk = (risk: ReportSectionReadModel["risks"][number]): string | null =>
  risk.projectId ?? null;
const productIdOfDecision = (
  decision: ReportSectionReadModel["decisions"][number],
): string | null => decision.productId ?? null;

// Every changed record selection a draft patch applies, so the memory only sees
// the saves the lead actually made. Order is not a choice, so reordered stage
// arrays are unchanged; status/placement patches carry no selection change.
function sequenceStageSelections(
  previous: ReportSectionReadModel,
  patches: readonly DraftPatch[],
): readonly SavedStageSelection[] {
  const initial = { section: previous, selections: [] as readonly SavedStageSelection[] };
  return patches.reduce(
    (state, entry) => ({
      section: applyDraftPatch(state.section, entry),
      selections: [...state.selections, ...changedStageSelections(state.section, entry)],
    }),
    initial,
  ).selections;
}

function createdRecordSelections(
  previous: ReportSectionReadModel,
  patch: CreatedRecordPatch,
): readonly SavedStageSelection[] {
  const next = applyCreatedRecordPatch(previous, patch);
  return next === previous
    ? []
    : changedSelections(
        contextualSelectionRows(previous, patch.record.kind),
        contextualSelectionRows(next, patch.record.kind),
      );
}

function weekItemSelections(
  previous: ReportSectionReadModel,
  patch: Extract<DraftPatch, { readonly kind: "week-items" }>,
): readonly SavedStageSelection[] {
  const previousItems = previous.items.filter((item) => item.type === patch.week);
  return changedSelections(
    previousItems.map((item) => ({
      id: item.id,
      productId: productIdOfItem(item),
      stageNames: item.stageNames,
    })),
    patch.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      stageNames: item.stageNames,
    })),
  );
}

function riskSelections(
  previous: ReportSectionReadModel,
  patch: Extract<DraftPatch, { readonly kind: "risks" }>,
): readonly SavedStageSelection[] {
  return changedSelections(
    previous.risks.map((risk) => ({
      id: risk.id,
      productId: productIdOfRisk(risk),
      stageNames: risk.stageNames,
    })),
    patch.risks.map((risk) => ({
      id: risk.id,
      productId: risk.productId,
      stageNames: risk.stageNames,
    })),
  );
}

function decisionSelections(
  previous: ReportSectionReadModel,
  patch: Extract<DraftPatch, { readonly kind: "decisions" }>,
): readonly SavedStageSelection[] {
  return changedSelections(
    previous.decisions.map((decision) => ({
      id: decision.id,
      productId: productIdOfDecision(decision),
      stageNames: decision.stageNames,
    })),
    patch.decisions.map((decision) => ({
      id: decision.id,
      productId: decision.productId,
      stageNames: decision.stageNames,
    })),
  );
}

export function changedStageSelections(
  previous: ReportSectionReadModel | null,
  patch: DraftPatch,
): readonly SavedStageSelection[] {
  if (previous === null) return [];
  switch (patch.kind) {
    case "create-record":
    case "replace-created-record":
      return createdRecordSelections(previous, patch);
    case "week-items":
      return weekItemSelections(previous, patch);
    case "risks":
      return riskSelections(previous, patch);
    case "decisions":
      return decisionSelections(previous, patch);
    case "patch-sequence":
      return sequenceStageSelections(previous, patch.patches);
    case "activity-status":
    case "complete-item":
    case "confirm-carried":
    case "discard-created-record":
    case "item-patch":
    case "move-item":
    case "pause-item":
    case "products":
    case "restore-edit":
    default:
      return [];
  }
}

interface StageSelectionRow {
  // Draft-only rows may not carry a stored id until the save is echoed.
  readonly id?: string | undefined;
  readonly productId: string | null | undefined;
  readonly stageNames: readonly string[];
}

function contextualSelectionRows(
  section: ReportSectionReadModel,
  kind: "risk" | "decision",
): readonly StageSelectionRow[] {
  return kind === "risk"
    ? section.risks.map((row) => ({
        id: row.id,
        productId: row.projectId,
        stageNames: row.stageNames,
      }))
    : section.decisions.map((row) => ({
        id: row.id,
        productId: row.productId,
        stageNames: row.stageNames,
      }));
}

function changedSelections(
  previous: readonly StageSelectionRow[],
  next: readonly StageSelectionRow[],
): readonly SavedStageSelection[] {
  const previousById = new Map(
    previous.flatMap((row) => (row.id === undefined ? [] : [[row.id, row]])),
  );
  return next.flatMap((row) => {
    const before = row.id === undefined ? undefined : previousById.get(row.id);
    if (
      before !== undefined &&
      before.productId === row.productId &&
      sameStageSet(before.stageNames, row.stageNames)
    ) {
      return [];
    }
    if (row.id === undefined) return [];
    return [
      {
        recordId: row.id,
        productId: row.productId,
        stageNames: row.stageNames,
      },
    ];
  });
}
