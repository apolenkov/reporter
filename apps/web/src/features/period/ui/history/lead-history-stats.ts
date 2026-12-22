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

// Drafts and reopened weeks are provisional, so only completed weeks compare.
export function deriveHistoryStats(entries: readonly HistoryEntry[]): HistoryStats {
  const completed = entries.filter(({ status }) => COMPLETED_WEEK_STATUSES.has(status));
  const [latest, previous] = completed;
  return { total: entries.length, submitted: completed.length, latest, previous };
}

export type WeekTone = "blocked" | "at-risk" | "on-track" | "none";

/**
 * The worst product status of a week. A week with a product that has no status
 * is not on track, and a draft has no result to show yet.
 */
export function worstWeekTone({
  status,
  trafficLights,
}: Pick<HistoryEntry, "status" | "trafficLights">): WeekTone {
  if (status === "draft") return "none";
  if (trafficLights.red > 0) return "blocked";
  if (trafficLights.yellow > 0) return "at-risk";
  return trafficLights.green > 0 && trafficLights.empty === 0 ? "on-track" : "none";
}
