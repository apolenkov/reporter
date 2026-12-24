import type { AppLocale } from "../../../../../../i18n/config";
import { getPauseReasonError } from "../../../../../../shared/ui/forms/pause-reason-validation";
import {
  buildMoveItemPatch,
  type DraftPatch,
  type KanbanItem,
  pauseItemPatch,
} from "../../../../../report-sections";
import { buildKanbanItemForUnit } from "../guided-weekly-state/guided-weekly-carry-support";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { CarryPlacement } from "./guided-weekly-actions";
import type { CarryDestination } from "./guided-weekly-model";

export type CarryFailureReason = "exists" | "stage" | "move";

export interface CarryFailure {
  readonly stableId: string;
  readonly text: string;
  readonly reason: CarryFailureReason;
}

function newItemStatus(
  candidate: CarryPlacement["candidate"],
  destination: CarryDestination,
): KanbanItem["status"] {
  if (destination === "pause") return "paused";
  if (candidate.workflowStatus === "paused") return "paused";
  return destination === "next" ? "planned" : "in-progress";
}

function newItemPausedReason(
  candidate: CarryPlacement["candidate"],
  destination: CarryDestination,
  reason: string | null,
): string | null {
  if (destination === "pause") return reason;
  if (candidate.workflowStatus === "paused") return candidate.pausedReason;
  return null;
}

interface ApplyAccumulator {
  readonly current: readonly KanbanItem[];
  readonly next: readonly KanbanItem[];
  readonly carriedItemIds: readonly string[];
  readonly rowPatches: readonly DraftPatch[];
  readonly appliedCount: number;
  readonly appliedIds: readonly string[];
  readonly failures: readonly CarryFailure[];
  readonly missingReasonId: string | null;
}

const EMPTY_ACCUMULATOR: ApplyAccumulator = {
  current: [],
  next: [],
  carriedItemIds: [],
  rowPatches: [],
  appliedCount: 0,
  appliedIds: [],
  failures: [],
  missingReasonId: null,
};

function failureOf(placement: CarryPlacement, reason: CarryFailureReason): CarryFailure {
  return { stableId: placement.candidate.stableId, text: placement.candidate.text, reason };
}

function failed(acc: ApplyAccumulator, placement: CarryPlacement, reason: CarryFailureReason) {
  return { ...acc, failures: [...acc.failures, failureOf(placement, reason)] };
}

function sectionHasStableId(editor: ReadyEditor, stableId: string): boolean {
  return editor.draft.section.items.some((row) => row.stableId === stableId);
}

function createNewItem(
  editor: ReadyEditor,
  placement: CarryPlacement,
  reason: string | null,
): KanbanItem | null {
  const { candidate, destination } = placement;
  return buildKanbanItemForUnit(editor, {
    unitKind: candidate.unitKind,
    unitId: candidate.unitId,
    text: candidate.text,
    preferredStages: candidate.stageNames,
    allowStageFallback: false,
    status: newItemStatus(candidate, destination),
    stableId: candidate.stableId,
    priorityRank: candidate.priorityRank,
    pausedReason: newItemPausedReason(candidate, destination, reason),
  });
}

function activeCurrentRow(editor: ReadyEditor, stableId: string) {
  return editor.draft.section.items.find(
    (row) => row.stableId === stableId && row.type === "current" && row.resolution == null,
  );
}

interface ExistingWrite {
  readonly patches: readonly DraftPatch[];
  readonly applied: number;
  readonly failure?: CarryFailureReason | undefined;
}

function existingCurrentWrite(
  editor: ReadyEditor,
  placement: CarryPlacement,
  reason: string | null,
): ExistingWrite {
  const row = activeCurrentRow(editor, placement.candidate.stableId);
  if (!row?.id || placement.destination === "current")
    return { patches: [], applied: 0, failure: "move" };
  if (row.workflowStatus === "done") return { patches: [], applied: 0, failure: "move" };
  if (placement.destination === "next") {
    const patch = buildMoveItemPatch(editor.draft.section, row.id, "next");
    return patch ? { patches: [patch], applied: 1 } : { patches: [], applied: 0, failure: "move" };
  }
  return {
    patches: [
      {
        kind: "item-patch",
        itemId: row.id,
        patch: { ...pauseItemPatch(reason ?? ""), carriedOver: false },
      },
    ],
    applied: 1,
  };
}

function addNewItem(
  acc: ApplyAccumulator,
  placement: CarryPlacement,
  { editor, reason }: { readonly editor: ReadyEditor; readonly reason: string | null },
): ApplyAccumulator {
  if (sectionHasStableId(editor, placement.candidate.stableId))
    return failed(acc, placement, "exists");
  const { destination } = placement;
  const created = createNewItem(editor, placement, reason);
  if (!created) return failed(acc, placement, "stage");
  const nextAcc = {
    ...acc,
    appliedCount: acc.appliedCount + 1,
    appliedIds: [...acc.appliedIds, placement.candidate.stableId],
  };
  if (destination === "next") return { ...nextAcc, next: [...acc.next, created] };
  if (destination === "pause") return { ...nextAcc, current: [...acc.current, created] };
  return {
    ...nextAcc,
    current: [...acc.current, created],
    carriedItemIds: [...acc.carriedItemIds, created.id],
  };
}

function rewriteCurrentRow(
  acc: ApplyAccumulator,
  placement: CarryPlacement,
  { editor, reason }: { readonly editor: ReadyEditor; readonly reason: string | null },
): ApplyAccumulator {
  const write = existingCurrentWrite(editor, placement, reason);
  if (write.failure) return failed(acc, placement, write.failure);
  return {
    ...acc,
    rowPatches: [...acc.rowPatches, ...write.patches],
    appliedCount: acc.appliedCount + write.applied,
    appliedIds: [...acc.appliedIds, placement.candidate.stableId],
  };
}

function applyPlacement(
  acc: ApplyAccumulator,
  placement: CarryPlacement,
  { editor, locale }: { readonly editor: ReadyEditor; readonly locale: AppLocale },
): ApplyAccumulator {
  const { candidate, destination } = placement;
  if (candidate.storedDestination === destination) return acc;
  const trimmed = placement.pauseReason?.trim() ?? "";
  const reason = trimmed === "" ? null : trimmed;
  if (destination === "pause" && getPauseReasonError(reason ?? "", locale))
    return { ...acc, missingReasonId: acc.missingReasonId ?? candidate.stableId };
  if (candidate.storedDestination !== "current")
    return addNewItem(acc, placement, { editor, reason });
  return rewriteCurrentRow(acc, placement, { editor, reason });
}

function weekItemsPatch(
  week: "current" | "next",
  base: readonly KanbanItem[],
  created: readonly KanbanItem[],
): readonly DraftPatch[] {
  if (created.length === 0) return [];
  return [{ kind: "week-items", week, items: [...base, ...created] }];
}

function carriedOverPatches(ids: readonly string[]): readonly DraftPatch[] {
  return ids.map((itemId) => ({ kind: "item-patch", itemId, patch: { carriedOver: true } }));
}

interface CarryApplyPatches {
  readonly patches: readonly DraftPatch[];
  readonly appliedCount: number;
  // The first row whose pause reason is missing or not allowed: nothing is written.
  readonly missingReasonId: string | null;
  readonly appliedStableIds: readonly string[];
  readonly failures: readonly CarryFailure[];
}

function allPatches(editor: ReadyEditor, acc: ApplyAccumulator): readonly DraftPatch[] {
  const view = editor.view.viewModel;
  return [
    ...weekItemsPatch("current", view.ownCurrentWeekItems, acc.current),
    ...weekItemsPatch("next", view.ownNextWeekItems, acc.next),
    ...acc.rowPatches,
    ...carriedOverPatches(acc.carriedItemIds),
  ];
}

// Builds the one atomic patch for every changed destination choice. Rows whose
// chosen destination equals the stored one produce no patch.
export function buildCarryApplyPatches(
  editor: ReadyEditor,
  placements: readonly CarryPlacement[],
  locale: AppLocale = "en",
): CarryApplyPatches {
  const acc = placements.reduce<ApplyAccumulator>(
    (state, placement) => applyPlacement(state, placement, { editor, locale }),
    EMPTY_ACCUMULATOR,
  );
  const { missingReasonId, failures } = acc;
  if (missingReasonId !== null)
    return { patches: [], appliedCount: 0, missingReasonId, appliedStableIds: [], failures };
  return {
    patches: allPatches(editor, acc),
    appliedCount: acc.appliedCount,
    missingReasonId,
    appliedStableIds: acc.appliedIds,
    failures,
  };
}
