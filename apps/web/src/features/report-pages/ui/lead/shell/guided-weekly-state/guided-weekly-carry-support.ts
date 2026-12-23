import { safeText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import type {
  CarriedSummaryItem,
  CarryDestination,
} from "../guided-weekly-flow/guided-weekly-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

const EMPTY_IDS: ReadonlySet<string> = new Set();

export function carryStepBadge(
  t: ReturnType<typeof createTranslatorFor<"guided">>,
  openCarryCount: number,
  carriedCount: number,
): string {
  if (openCarryCount > 0) return t("stepper.step1.open", { count: openCarryCount });
  if (carriedCount > 0) return t("stepper.step1.carried", { count: carriedCount });
  return t("stepper.step1.allHandled");
}

function resolveStagesForProduct(
  editor: ReadyEditor,
  productId: string,
  preferred: readonly string[],
  allowFallback: boolean,
): readonly string[] | null {
  const owned = ownedStagesForProject(editor.draft.section, productId);
  if (owned.length === 0) return null;
  if (preferred.length > 0)
    return preferred.every((stage) => owned.includes(stage)) ? [...preferred] : null;
  const firstOwned = allowFallback ? owned.at(0) : undefined;
  return firstOwned ? [firstOwned] : null;
}

interface KanbanItemInput {
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly text: string;
  readonly preferredStages: readonly string[];
  readonly allowStageFallback: boolean;
  readonly status: KanbanItem["status"];
  readonly stableId: string;
  readonly priorityRank?: number | null | undefined;
  readonly pausedReason?: string | null | undefined;
}

export function buildKanbanItemForUnit(
  editor: ReadyEditor,
  input: KanbanItemInput,
): KanbanItem | null {
  const author = editor.view.viewModel.currentUser.name;
  const id = crypto.randomUUID();
  if (input.unitKind === "product") {
    const product = editor.view.viewModel.products.find((entry) => entry.id === input.unitId);
    const stageNames = resolveStagesForProduct(
      editor,
      input.unitId,
      input.preferredStages,
      input.allowStageFallback,
    );
    if (!product || !stageNames) return null;
    return {
      id,
      stableId: input.stableId,
      parent: { kind: "product", id: product.id },
      productId: product.id,
      productName: product.name,
      activityId: null,
      stageNames,
      status: input.status,
      text: input.text,
      author,
      ...(input.priorityRank != null ? { priorityRank: input.priorityRank } : {}),
      pausedReason: input.status === "paused" ? (input.pausedReason ?? null) : null,
      nextStepText: null,
    };
  }
  const activity = editor.view.viewModel.activityOptions.find((entry) => entry.id === input.unitId);
  if (!activity) return null;
  return {
    id,
    stableId: input.stableId,
    parent: { kind: "activity", id: activity.id },
    productId: null,
    productName: activity.name,
    activityId: activity.id,
    activityName: activity.name,
    stageNames: [],
    status: input.status,
    text: input.text,
    author,
    ...(input.priorityRank != null ? { priorityRank: input.priorityRank } : {}),
    pausedReason: input.status === "paused" ? (input.pausedReason ?? null) : null,
    nextStepText: null,
  };
}

function validatePastedLines(
  lines: readonly string[],
  t: ReturnType<typeof createTranslatorFor<"leadPeriod">>,
): {
  readonly validLines: readonly string[];
  readonly error: string | null;
} {
  const nonEmpty = lines.map((line) => line.trim()).filter((line) => line.length > 0);
  if (nonEmpty.length === 0) {
    return { validLines: [], error: t("guided.emptyClipboard") };
  }
  const invalid = nonEmpty.find((line) => !safeText().safeParse(line).success);
  if (invalid !== undefined) {
    const parsed = safeText().safeParse(invalid);
    const error = parsed.success
      ? t("guided.invalidLines")
      : (parsed.error.issues[0]?.message ?? t("guided.invalidLines"));
    return { validLines: [], error };
  }
  return { validLines: nonEmpty, error: null };
}

export function buildPastedWeekItems(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget,
  lines: readonly string[],
  locale: AppLocale = "en",
): {
  readonly nextItems: readonly KanbanItem[];
  readonly addedStableIds: readonly string[];
  readonly addedCount: number;
  readonly error: string | null;
} {
  const t = createTranslatorFor(locale, "leadPeriod");
  const validated = validatePastedLines(lines, t);
  if (validated.error) {
    return { nextItems: [], addedStableIds: [], addedCount: 0, error: validated.error };
  }

  const existing =
    target.source === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  const preferredStages = target.stageName ? [target.stageName] : [];
  const status: KanbanItem["status"] = target.source === "next" ? "planned" : "in-progress";
  const stableIds = validated.validLines
    .map(() => crypto.randomUUID())
    .toSorted((left, right) => (left < right ? -1 : Number(left > right)));
  const created = validated.validLines
    .map((text, index) =>
      buildKanbanItemForUnit(editor, {
        unitKind: target.unitKind,
        unitId: target.unitId,
        text,
        preferredStages,
        allowStageFallback: true,
        status,
        stableId: stableIds[index] ?? crypto.randomUUID(),
      }),
    )
    .filter((entry): entry is KanbanItem => entry !== null);

  if (created.length === 0) {
    return {
      nextItems: [],
      addedStableIds: [],
      addedCount: 0,
      error: t("guided.noEditableStage"),
    };
  }

  return {
    nextItems: [...existing, ...created],
    addedStableIds: created
      .map((entry) => entry.stableId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
    addedCount: created.length,
    error: null,
  };
}

export function existingStableIds(model: StatusOverviewModel): ReadonlySet<string> {
  const ids = model.units.flatMap((unit) => [
    ...unit.columns.currentWeek.items.map((item) => item.stableId),
    ...unit.columns.nextWeek.items.map((item) => item.stableId),
  ]);
  return new Set(ids.filter((id): id is string => id !== null));
}

export function sectionStableIds(
  items: readonly { readonly stableId?: string | null | undefined }[],
): ReadonlySet<string> {
  return new Set(items.flatMap((item) => (item.stableId ? [item.stableId] : [])));
}

export function deduplicateByStableId<T extends { readonly stableId: string }>(
  candidates: readonly T[],
): readonly T[] {
  const seen = new Set<string>();
  return candidates.filter((entry) => {
    if (seen.has(entry.stableId)) return false;
    seen.add(entry.stableId);
    return true;
  });
}

function sourceStableIds(
  model: StatusOverviewModel,
  sessionCarriedIds: ReadonlySet<string>,
  priorOpenStableIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const ids = new Set<string>(sessionCarriedIds);
  for (const id of priorOpenStableIds) ids.add(id);
  for (const unit of model.units) {
    for (const item of [...unit.columns.lastWeek.items, ...unit.columns.priorCommitments.items]) {
      if (item.stableId) ids.add(item.stableId);
    }
  }
  return ids;
}

function carriedDestination(item: StatusOverviewItem, lane: "current" | "next"): CarryDestination {
  if (item.workflowStatus === "paused") return "pause";
  if (lane === "next" || item.nextStepText?.trim()) return "next";
  return "current";
}

function laneCarriedItems(
  unitName: string,
  lane: "current" | "next",
  items: readonly StatusOverviewItem[],
  sources: ReadonlySet<string>,
): readonly CarriedSummaryItem[] {
  return items
    .filter(
      (item): item is StatusOverviewItem & { readonly stableId: string } =>
        item.stableId !== null && item.resolution === null && sources.has(item.stableId),
    )
    .map((item) => ({
      stableId: item.stableId,
      text: item.text,
      unitName,
      stageNames: item.stageNames,
      destination: carriedDestination(item, lane),
    }));
}

const CARRIED_PRIORITY: Record<CarryDestination, number> = {
  current: 1,
  next: 2,
  pause: 3,
};

function oneRowPerStableId(items: readonly CarriedSummaryItem[]): readonly CarriedSummaryItem[] {
  const chosen = new Map<string, CarriedSummaryItem>();
  for (const item of items) {
    const existing = chosen.get(item.stableId);
    if (!existing || CARRIED_PRIORITY[item.destination] > CARRIED_PRIORITY[existing.destination]) {
      chosen.set(item.stableId, item);
    }
  }
  return [...chosen.values()];
}

export function collectCarriedItems(
  model: StatusOverviewModel,
  sessionCarriedIds: ReadonlySet<string>,
  priorOpenStableIds: ReadonlySet<string> = EMPTY_IDS,
): readonly CarriedSummaryItem[] {
  const sources = sourceStableIds(model, sessionCarriedIds, priorOpenStableIds);
  if (sources.size === 0) return [];
  const raw = model.units.flatMap((unit) => [
    ...laneCarriedItems(unit.name, "current", unit.columns.currentWeek.items, sources),
    ...laneCarriedItems(unit.name, "next", unit.columns.nextWeek.items, sources),
  ]);
  return oneRowPerStableId(raw);
}
