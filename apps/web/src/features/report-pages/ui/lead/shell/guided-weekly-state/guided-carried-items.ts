import type { StatusOverviewItem, StatusOverviewModel } from "../../../../../report-sections";
import type { CarriedSummaryItem, CarryOutcome } from "../guided-weekly-flow/guided-weekly-model";

const EMPTY_IDS: ReadonlySet<string> = new Set();

function sourceStableIds(
  model: StatusOverviewModel,
  priorOpenStableIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const fromUnits = model.units
    .flatMap((unit) => [...unit.columns.lastWeek.items, ...unit.columns.priorCommitments.items])
    .flatMap((item) => (item.stableId ? [item.stableId] : []));
  return new Set([...priorOpenStableIds, ...fromUnits]);
}

function carriedOutcome(item: StatusOverviewItem, lane: "current" | "next"): CarryOutcome {
  if (item.resolution !== null) return "wont_do";
  if (item.workflowStatus === "done") return "done";
  if (item.workflowStatus === "paused") return "pause";
  if (lane === "next" || item.nextStepText?.trim()) return "next";
  return "current";
}

function laneCarriedItems(
  { unitName, lane }: { readonly unitName: string; readonly lane: "current" | "next" },
  items: readonly StatusOverviewItem[],
  sources: ReadonlySet<string>,
): readonly CarriedSummaryItem[] {
  return items
    .filter(
      (item): item is StatusOverviewItem & { readonly stableId: string } =>
        item.stableId !== null && sources.has(item.stableId),
    )
    .map((item) => ({
      stableId: item.stableId,
      text: item.text,
      unitName,
      stageNames: item.stageNames,
      outcome: carriedOutcome(item, lane),
    }));
}

const CARRIED_PRIORITY: Record<CarryOutcome, number> = {
  current: 1,
  next: 2,
  pause: 3,
  done: 4,
  wont_do: 5,
};

function oneRowPerStableId(items: readonly CarriedSummaryItem[]): readonly CarriedSummaryItem[] {
  const chosen = new Map<string, CarriedSummaryItem>();
  for (const item of items) {
    const existing = chosen.get(item.stableId);
    if (!existing || CARRIED_PRIORITY[item.outcome] > CARRIED_PRIORITY[existing.outcome]) {
      chosen.set(item.stableId, item);
    }
  }
  return [...chosen.values()];
}

export function collectCarriedItems(
  model: StatusOverviewModel,
  priorOpenStableIds: ReadonlySet<string> = EMPTY_IDS,
): readonly CarriedSummaryItem[] {
  const sources = sourceStableIds(model, priorOpenStableIds);
  if (sources.size === 0) return [];
  const raw = model.units.flatMap((unit) => [
    ...laneCarriedItems(
      { unitName: unit.name, lane: "current" },
      unit.columns.currentWeek.items,
      sources,
    ),
    ...laneCarriedItems(
      { unitName: unit.name, lane: "next" },
      unit.columns.nextWeek.items,
      sources,
    ),
  ]);
  return oneRowPerStableId(raw);
}
