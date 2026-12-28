import { compareReportRecords } from "@weeklyreport/shared";

type OrderedReportItem = Parameters<typeof compareReportRecords>[0];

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
      compareReportRecords(a as OrderedReportItem, b as OrderedReportItem),
    );
  }
  return [...items].sort((a, b) => compareReportRecords(select(a), select(b)));
}
