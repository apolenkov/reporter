// Ranked rows float ascending; equal or unranked rows sort by durable stableId
// ascending (report-record-ordering) and otherwise keep source order.
interface OrderedReportItem {
  readonly priorityRank?: number | null | undefined;
  readonly stableId?: string | null | undefined;
}

function compareReportItemOrder(a: OrderedReportItem, b: OrderedReportItem): number {
  const rankDiff =
    (a.priorityRank ?? Number.MAX_SAFE_INTEGER) - (b.priorityRank ?? Number.MAX_SAFE_INTEGER);
  if (rankDiff !== 0) return rankDiff;
  const left = a.stableId?.length ? a.stableId : null;
  const right = b.stableId?.length ? b.stableId : null;
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left < right ? -1 : 1;
}

export function sortByPriorityRank<T extends OrderedReportItem>(items: readonly T[]): T[];
export function sortByPriorityRank<T>(
  items: readonly T[],
  select: (entry: T) => OrderedReportItem,
): T[];
export function sortByPriorityRank<T>(
  items: readonly T[],
  select?: (entry: T) => OrderedReportItem,
): T[] {
  if (!select) {
    return [...items].sort((a, b) =>
      compareReportItemOrder(a as OrderedReportItem, b as OrderedReportItem),
    );
  }
  return [...items].sort((a, b) => compareReportItemOrder(select(a), select(b)));
}
