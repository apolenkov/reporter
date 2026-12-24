import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import type { STATUS_OVERVIEW_COLUMNS } from "../status-overview-item-metadata/status-overview-layout";

export type WeekColumn = (typeof STATUS_OVERVIEW_COLUMNS)[number];

export function editorBelongsToWeekItem(
  item: StatusOverviewItem,
  source: WeekColumn["source"],
  editorSlot: ItemHandlers["editorSlot"],
): boolean {
  if (!editorSlot || editorSlot.mode === "create" || editorSlot.source !== source) return false;
  if (editorSlot.stableId) return item.stableId === editorSlot.stableId;
  return Boolean(editorSlot.recordId && item.recordId === editorSlot.recordId);
}

function currentWeekItem(
  row: StatusOverviewLineageRow,
  offerExistingNext: boolean,
): StatusOverviewItem | null {
  if (row.current) return row.current;
  if (row.answerState === "pending") return row.priorCommitment;
  return offerExistingNext && row.priorCommitment
    ? { ...row.priorCommitment, verdict: "pending" as const }
    : null;
}

export function itemInWeek(
  row: StatusOverviewLineageRow,
  source: WeekColumn["source"],
  offerExistingNext: boolean,
): StatusOverviewItem | null {
  if (source === "previous") return row.last;
  if (source === "next") return row.next;
  return currentWeekItem(row, offerExistingNext);
}

interface ShouldOfferExistingNextOptions {
  readonly keptNext: boolean;
  readonly keptNextStableIds: ReadonlySet<string> | undefined;
}

export function shouldOfferExistingNext(
  row: StatusOverviewLineageRow,
  hasVerdict: boolean,
  { keptNext, keptNextStableIds }: ShouldOfferExistingNextOptions,
): boolean {
  const nextKey = row.next?.recordId ?? row.next?.key;
  if (!hasVerdict || row.answerState !== "next" || nextKey === undefined || keptNext) {
    return false;
  }
  if (row.stableId !== null && keptNextStableIds?.has(row.stableId) === true) return false;
  return !row.next?.outcomeHistory.some(
    (event) => event.outcome === "plan_next" && event.afterState.type === "next",
  );
}
