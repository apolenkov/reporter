import type { HistoryEntry } from "../../../report-sections";

const COMPLETED_WEEK_STATUSES: ReadonlySet<HistoryEntry["status"]> = new Set([
  "submitted",
  "published",
  "archived",
]);

export interface HistoryStats {
  readonly total: number;
  readonly submitted: number;
  readonly latest: HistoryEntry | undefined;
  readonly previous: HistoryEntry | undefined;
}

// Drafts and reopened weeks are provisional, so only completed weeks compare. A
// lead who resubmitted a reopened week did submit it, but it is not final yet.
export function deriveHistoryStats(entries: readonly HistoryEntry[]): HistoryStats {
  const submitted = entries.filter(({ status }) => COMPLETED_WEEK_STATUSES.has(status));
  const [latest, previous] = submitted.filter(({ reopened }) => reopened !== true);
  return { total: entries.length, submitted: submitted.length, latest, previous };
}

export function isComparableWeek(entry: HistoryEntry): boolean {
  return COMPLETED_WEEK_STATUSES.has(entry.status) && entry.reopened !== true;
}

export function previousCompletedWeeks(
  entries: readonly HistoryEntry[],
): ReadonlyMap<string, HistoryEntry> {
  const completed = entries.filter(isComparableWeek);
  return new Map(
    completed.flatMap((entry, index) => {
      const previous = completed[index + 1];
      return previous ? [[entry.id, previous] as const] : [];
    }),
  );
}

const CHANGES = [
  {
    pick: (entry: HistoryEntry) => entry.trafficLights.red,
    more: "historyList.moreBlocked",
    fewer: "historyList.fewerBlocked",
  },
  {
    pick: (entry: HistoryEntry) => entry.trafficLights.yellow,
    more: "historyList.moreAtRisk",
    fewer: "historyList.fewerAtRisk",
  },
  {
    pick: (entry: HistoryEntry) => entry.trafficLights.empty,
    more: "historyList.moreWithoutStatus",
    fewer: "historyList.fewerWithoutStatus",
  },
  {
    pick: (entry: HistoryEntry) => entry.trafficLights.green,
    more: "historyList.moreOnTrack",
    fewer: "historyList.fewerOnTrack",
  },
  {
    pick: (entry: HistoryEntry) => entry.riskCount,
    more: "historyList.moreRisks",
    fewer: "historyList.fewerRisks",
  },
  {
    pick: (entry: HistoryEntry) => entry.itemCount,
    more: "historyList.moreItems",
    fewer: "historyList.fewerItems",
  },
] as const;

type HistoryChangeKey = (typeof CHANGES)[number]["more" | "fewer"];

export function compareHistoryWeeks(
  entry: HistoryEntry,
  previous: HistoryEntry,
): HistoryChangeKey[] {
  return CHANGES.flatMap(({ pick, more, fewer }) => {
    const delta = pick(entry) - pick(previous);
    return delta === 0 ? [] : [delta > 0 ? more : fewer];
  });
}
