// Column building for one Overview unit; single-row projection lives in
// ./status-overview-item-projection.
import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { sortByPriorityRank } from "../priority/priority-sort";
import type {
  StatusOverviewItem,
  StatusOverviewProjectionSource,
  StatusOverviewSection,
  StatusOverviewUnit,
  StatusOverviewUnitKind,
} from "../status-overview-next-step/status-overview";
import {
  hasNextCommitment,
  isPreviousPlanItem,
  type ItemProjectionContext,
  stableIdentity,
  statusOverviewItemParent,
  toOverviewItem,
} from "./status-overview-item-projection";

type SectionItem = ReportSectionReadModel["items"][number];

interface UnitRef {
  readonly kind: StatusOverviewUnitKind;
  readonly id: string;
}

function itemsForUnit(
  items: readonly SectionItem[],
  source: "current" | "next",
  unit: UnitRef,
): SectionItem[] {
  return items.filter((item) => {
    const parent = statusOverviewItemParent(item);
    const inColumn = source === "next" ? hasNextCommitment(item) : item.type === "current";
    return inColumn && parent?.kind === unit.kind && parent.id === unit.id;
  });
}

/** Stable ids the previous week committed to keep, none of them resolved. */
function priorStableIds(previous: StatusOverviewSection | null): Set<string> {
  return new Set(
    (previous?.items ?? [])
      .filter((item) => hasNextCommitment(item) && item.resolution == null)
      .flatMap((item) => {
        const stableId = stableIdentity(item);
        return stableId === null ? [] : [stableId];
      }),
  );
}

function takesOver(item: SectionItem, known: SectionItem | undefined): boolean {
  return known === undefined || (known.type === "next" && item.type === "current");
}

/** This week's records by stable id; the Current record wins over the Next one. */
function indexCurrentByStableId(items: readonly SectionItem[]): Map<string, SectionItem> {
  const byStableId = new Map<string, SectionItem>();
  for (const item of items) {
    const stableId = stableIdentity(item);
    if (stableId !== null && takesOver(item, byStableId.get(stableId)))
      byStableId.set(stableId, item);
  }
  return byStableId;
}

/** Last-week rows: the unit's parent and the column's kind of record. */
function belongsToUnit(item: SectionItem, unit: UnitRef, results: boolean): boolean {
  const parent = statusOverviewItemParent(item);
  return (
    parent?.kind === unit.kind &&
    parent.id === unit.id &&
    (results ? item.type === "current" : isPreviousPlanItem(item))
  );
}

function historicalColumn(
  results: boolean,
  unit: UnitRef,
  context: ItemProjectionContext,
): StatusOverviewUnit["columns"]["lastWeek"] {
  if (context.input.previousPlan.availability === "unavailable")
    return {
      availability: "unavailable",
      reason: context.input.previousPlan.reason,
      items: [],
    };
  const records = sortByPriorityRank(
    (context.previous?.items ?? []).filter((item) => belongsToUnit(item, unit, results)),
  );
  return {
    availability: "available",
    items: records.map((item, index) =>
      toOverviewItem(
        item,
        { source: "previous", index },
        {
          ...context,
          historicalResult: results,
        },
      ),
    ),
  };
}

export function buildStatusOverviewColumns(
  kind: StatusOverviewUnitKind,
  id: string,
  input: StatusOverviewProjectionSource,
  previous: StatusOverviewSection | null,
): StatusOverviewUnit["columns"] {
  const context = {
    input,
    priorIds: priorStableIds(previous),
    currentByStableId: indexCurrentByStableId(input.currentSection.items),
    previous,
  };
  const unit = { kind, id };
  const ordered = sortByPriorityRank(input.currentSection.items);
  const project = (items: readonly SectionItem[], source: StatusOverviewItem["source"]) =>
    items.map((item, index) => toOverviewItem(item, { source, index }, context));
  return {
    lastWeek: historicalColumn(true, unit, context),
    priorCommitments: historicalColumn(false, unit, context),
    currentWeek: {
      availability: "available",
      items: project(itemsForUnit(ordered, "current", unit), "current"),
    },
    nextWeek: {
      availability: "available",
      items: project(itemsForUnit(ordered, "next", unit), "next"),
    },
  };
}

export { statusOverviewItemActions } from "./status-overview-actions";
export { statusOverviewItemParent } from "./status-overview-item-projection";
