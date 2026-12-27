import {
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";

function byProjectName<T extends { readonly projectName: string }>(left: T, right: T): number {
  return left.projectName.localeCompare(right.projectName, "ru");
}

type HistoryRow = TrafficLightHistoryOutput["rows"][number];

const PRIORITY = {
  worsened: 0,
  improved: 1,
  risks: 2,
  incomparable: 3,
  unchanged: 4,
  noStatus: 5,
} as const;

function knownChangePriority(previous: CanonicalStatus, current: CanonicalStatus): number | null {
  if (previous === "empty" || current === "empty" || previous === current) return null;
  return CANONICAL_STATUS_PRECEDENCE[current] > CANONICAL_STATUS_PRECEDENCE[previous]
    ? PRIORITY.worsened
    : PRIORITY.improved;
}

function singlePeriodPriority(status: CanonicalStatus): number {
  return status === "empty"
    ? PRIORITY.noStatus
    : CANONICAL_STATUS_PRECEDENCE.blocked - CANONICAL_STATUS_PRECEDENCE[status];
}

function unchangedPriority(previous: CanonicalStatus, current: CanonicalStatus): number {
  if (previous === "empty" && current === "empty") return PRIORITY.noStatus;
  return previous === "empty" || current === "empty" ? PRIORITY.incomparable : PRIORITY.unchanged;
}

function rowPriority(row: HistoryRow, latest: number): number {
  const previous = trafficLightToCanonical(row.statuses[latest - 1]);
  const current = trafficLightToCanonical(row.statuses[latest]);
  if (latest === 0) return singlePeriodPriority(current);
  const changed = knownChangePriority(previous, current);
  if (changed !== null) return changed;
  if ((row.newRiskCounts[latest] ?? 0) > 0) return PRIORITY.risks;
  return unchangedPriority(previous, current);
}

interface HistoryGroups {
  readonly attention: readonly HistoryRow[];
  readonly unchanged: readonly HistoryRow[];
  readonly noStatus: readonly HistoryRow[];
}

/** Known changes first; a missing endpoint is never an unchanged comparison. */
export function groupHistoryRows(rows: readonly HistoryRow[], latest: number): HistoryGroups {
  const ranked = rows
    .map((row) => ({ row, priority: rowPriority(row, latest) }))
    .toSorted((a, b) => a.priority - b.priority || byProjectName(a.row, b.row));
  return {
    attention: ranked.filter(({ priority }) => priority < PRIORITY.unchanged).map(({ row }) => row),
    unchanged: ranked
      .filter(({ priority }) => priority === PRIORITY.unchanged)
      .map(({ row }) => row),
    noStatus: ranked.filter(({ priority }) => priority === PRIORITY.noStatus).map(({ row }) => row),
  };
}
