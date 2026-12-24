import type { StatusOverviewItem, StatusOverviewModel } from "../../../../../report-sections";
import type {
  CarriedSummaryItem,
  CarryDestination,
} from "../guided-weekly-flow/guided-weekly-model";

const EMPTY_IDS: ReadonlySet<string> = new Set();

function sourceStableIds(
  model: StatusOverviewModel,
  sessionCarriedIds: ReadonlySet<string>,
  priorOpenStableIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const fromUnits = model.units
    .flatMap((unit) => [...unit.columns.lastWeek.items, ...unit.columns.priorCommitments.items])
    .flatMap((item) => (item.stableId ? [item.stableId] : []));
  return new Set([...sessionCarriedIds, ...priorOpenStableIds, ...fromUnits]);
}

function carriedDestination(item: StatusOverviewItem, lane: "current" | "next"): CarryDestination {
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
