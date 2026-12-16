import type {
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";

export type GuidedWeeklyStep = "carry" | "write" | "preview";

export interface CarriedSummaryItem {
  readonly stableId: string;
  readonly text: string;
  readonly unitName: string;
  readonly stageNames: readonly string[];
  readonly destination: "current" | "next";
}

export interface CarryCandidate {
  readonly id: string;
  readonly stableId: string;
  readonly source: "prior-plan" | "last-week" | "open-work";
  readonly unitKey: string;
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly unitName: string;
  readonly periodLabel: string;
  readonly text: string;
  readonly stageNames: readonly string[];
  readonly priorityRank?: number | null | undefined;
  readonly workflowStatus: StatusOverviewItem["workflowStatus"];
  readonly pausedReason: string | null;
  readonly overviewItem?: StatusOverviewItem | undefined;
  readonly openWorkItem?: OpenWorkRegisterItem | undefined;
  readonly batchEligible: boolean;
  readonly carryDisabledReason?: string | null | undefined;
}

const EMPTY_IDS: ReadonlySet<string> = new Set();

function carryStageReason(
  unit: StatusOverviewUnit | undefined,
  stageNames: readonly string[],
): string | null {
  if (!unit || unit.historical || unit.kind !== "product") return null;
  const owned = new Set(unit.stages.map((stage) => stage.name));
  if (stageNames.length === 0) {
    return owned.size === 0
      ? "No editable stages for this product this week"
      : "This item has no stage to carry";
  }
  const missing = stageNames.filter((stage) => !owned.has(stage));
  if (missing.length === 1) return `${missing[0] ?? ""} is not in your stages this week`;
  if (missing.length > 1) return `${missing.join(", ")} are not in your stages this week`;
  return null;
}

function existingStableIds(model: StatusOverviewModel): ReadonlySet<string> {
  const ids = model.units.flatMap((unit) => [
    ...unit.columns.currentWeek.items.map((item) => item.stableId),
    ...unit.columns.nextWeek.items.map((item) => item.stableId),
  ]);
  return new Set(ids.filter((id): id is string => id !== null));
}

function unitNeedsNextAnswer(
  unit: StatusOverviewUnit,
  item: StatusOverviewItem,
  keptNextStableIds: ReadonlySet<string>,
): boolean {
  if (!item.stableId || keptNextStableIds.has(item.stableId)) return false;
  const inCurrent = unit.columns.currentWeek.items.some((row) => row.stableId === item.stableId);
  if (inCurrent) return false;
  const nextRow = unit.columns.nextWeek.items.find((row) => row.stableId === item.stableId);
  if (!nextRow) return false;
  return !nextRow.outcomeHistory.some(
    (event) => event.outcome === "plan_next" && event.afterState.type === "next",
  );
}

function priorPlanCandidate(params: {
  readonly unit: StatusOverviewUnit;
  readonly item: StatusOverviewItem;
  readonly periodLabel: string;
  readonly present: ReadonlySet<string>;
  readonly keptNextIds: ReadonlySet<string>;
}): CarryCandidate | null {
  const { unit, item, periodLabel, present, keptNextIds } = params;
  if (!item.stableId || item.resolution !== null) return null;
  const pending = item.verdict === "pending" && !present.has(item.stableId);
  const nextUnanswered = item.verdict === "next" && unitNeedsNextAnswer(unit, item, keptNextIds);
  if (!pending && !nextUnanswered) return null;
  const carryDisabledReason = carryStageReason(unit, item.stageNames);
  return {
    id: `prior:${item.stableId}`,
    stableId: item.stableId,
    source: "prior-plan",
    unitKey: unit.key,
    unitKind: unit.kind,
    unitId: unit.id,
    unitName: unit.name,
    periodLabel,
    text: item.text,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason,
    overviewItem: { ...item, verdict: "pending" },
    batchEligible: !unit.historical && !present.has(item.stableId) && carryDisabledReason === null,
    carryDisabledReason,
  };
}

function lastWeekCandidate(
  unit: StatusOverviewUnit,
  item: StatusOverviewItem,
  periodLabel: string,
  present: ReadonlySet<string>,
): CarryCandidate | null {
  if (
    unit.historical ||
    !item.stableId ||
    item.resolution !== null ||
    item.workflowStatus === "done" ||
    present.has(item.stableId)
  ) {
    return null;
  }
  const carryDisabledReason = carryStageReason(unit, item.stageNames);
  return {
    id: `last:${item.stableId}`,
    stableId: item.stableId,
    source: "last-week",
    unitKey: unit.key,
    unitKind: unit.kind,
    unitId: unit.id,
    unitName: unit.name,
    periodLabel,
    text: item.text,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason,
    overviewItem: item,
    batchEligible: carryDisabledReason === null,
    carryDisabledReason,
  };
}

function deduplicateByStableId(candidates: readonly CarryCandidate[]): readonly CarryCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((entry) => {
    if (seen.has(entry.stableId)) return false;
    seen.add(entry.stableId);
    return true;
  });
}

function collectPredecessorCandidates(
  model: StatusOverviewModel,
  present: ReadonlySet<string>,
  keptNextIds: ReadonlySet<string>,
): readonly CarryCandidate[] {
  const periodLabel = model.periods.previouslyPlanned ?? "Last week";
  const raw = model.units.flatMap((unit) => [
    ...unit.columns.priorCommitments.items
      .map((item) => priorPlanCandidate({ unit, item, periodLabel, present, keptNextIds }))
      .filter((entry): entry is CarryCandidate => entry !== null),
    ...unit.columns.lastWeek.items
      .map((item) => lastWeekCandidate(unit, item, periodLabel, present))
      .filter((entry): entry is CarryCandidate => entry !== null),
  ]);
  return deduplicateByStableId(raw);
}

function openWorkCandidate(
  entry: OpenWorkRegisterItem,
  unitByKey: ReadonlyMap<string, StatusOverviewUnit>,
): CarryCandidate {
  const item = entry.occurrence.item;
  const parent = entry.occurrence.parent;
  const unitKey = `${parent.kind}:${parent.id}`;
  const unit = unitByKey.get(unitKey);
  const fallbackName = parent.kind === "product" ? "Product" : "Activity";
  const carryDisabledReason = carryStageReason(unit, item.stageNames);
  return {
    id: `open:${item.stableId}`,
    stableId: item.stableId,
    source: "open-work",
    unitKey,
    unitKind: parent.kind,
    unitId: parent.id,
    unitName: parent.name ?? unit?.name ?? fallbackName,
    periodLabel: entry.periodLabel,
    text: item.text,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason ?? entry.automaticPauseReason ?? null,
    openWorkItem: entry,
    batchEligible: unit !== undefined && !unit.historical && carryDisabledReason === null,
    carryDisabledReason,
  };
}

export function collectCarryCandidates(
  model: StatusOverviewModel,
  openWorkItems: readonly OpenWorkRegisterItem[],
  keptNextIds: ReadonlySet<string> = new Set(),
): {
  readonly all: readonly CarryCandidate[];
  readonly predecessorCount: number;
} {
  const present = existingStableIds(model);
  const predecessor = collectPredecessorCandidates(model, present, keptNextIds);
  const seen = new Set(predecessor.map((entry) => entry.stableId));
  const unitByKey = new Map(model.units.map((unit) => [unit.key, unit]));
  const earlier = openWorkItems
    .filter((entry) => {
      const id = entry.occurrence.item.stableId;
      return !present.has(id) && !seen.has(id);
    })
    .map((entry) => openWorkCandidate(entry, unitByKey));

  return {
    all: deduplicateByStableId([...predecessor, ...earlier]),
    predecessorCount: predecessor.length,
  };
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

function laneCarriedItems(
  unitName: string,
  destination: "current" | "next",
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
      destination,
    }));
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
  const seen = new Set<string>();
  return raw.filter((entry) => {
    const key = `${entry.stableId}:${entry.destination}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
