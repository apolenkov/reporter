import {
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";

export interface TrendsStatusChange {
  readonly projectId: string;
  readonly projectName: string;
  readonly previous: CanonicalStatus;
  readonly current: CanonicalStatus;
}

export interface TrendsRiskIncrease {
  readonly projectId: string;
  readonly projectName: string;
  readonly newRisks: number;
}

export interface TrendsChanges {
  readonly improved: readonly TrendsStatusChange[];
  readonly worsened: readonly TrendsStatusChange[];
  /** Products whose status appeared or went missing between the two periods. */
  readonly unknown: readonly TrendsStatusChange[];
  readonly newRisks: readonly TrendsRiskIncrease[];
  /** New risks that belong to no product. */
  readonly otherNewRisks: number;
  readonly hasChanges: boolean;
}

type HistoryForChanges = Pick<
  TrafficLightHistoryOutput,
  "periods" | "rows" | "newRisksWithoutProduct"
>;

function byProjectName<T extends { readonly projectName: string }>(left: T, right: T): number {
  return left.projectName.localeCompare(right.projectName, "ru");
}

function statusChange(
  row: TrafficLightHistoryOutput["rows"][number],
  previousIndex: number,
  latestIndex: number,
): TrendsStatusChange | null {
  const previous = trafficLightToCanonical(row.statuses[previousIndex]);
  const current = trafficLightToCanonical(row.statuses[latestIndex]);
  if (previous === current) return null;
  return { projectId: row.projectId, projectName: row.projectName, previous, current };
}

// The server compares the records; counts alone cannot tell one risk from another.
function riskIncrease(
  row: TrafficLightHistoryOutput["rows"][number],
  latestIndex: number,
): TrendsRiskIncrease | null {
  const newRisks = row.newRiskCounts[latestIndex] ?? 0;
  if (newRisks === 0) return null;
  return { projectId: row.projectId, projectName: row.projectName, newRisks };
}

/** Status changes and risk increases between the two latest periods, name-sorted. */
function collectChanges(
  rows: TrafficLightHistoryOutput["rows"],
  previousIndex: number,
  latestIndex: number,
): { statusChanges: TrendsStatusChange[]; newRisks: TrendsRiskIncrease[] } {
  const changes = rows.map((row) => ({
    status: statusChange(row, previousIndex, latestIndex),
    risks: riskIncrease(row, latestIndex),
  }));
  return {
    statusChanges: changes
      .map((change) => change.status)
      .filter((change): change is TrendsStatusChange => change !== null)
      .toSorted(byProjectName),
    newRisks: changes
      .map((change) => change.risks)
      .filter((change): change is TrendsRiskIncrease => change !== null)
      .toSorted(byProjectName),
  };
}

/** Changes where the product status appeared or went missing are unknown, not better or worse. */
function classifyStatusChanges(statusChanges: readonly TrendsStatusChange[]): {
  improved: TrendsStatusChange[];
  worsened: TrendsStatusChange[];
  unknown: TrendsStatusChange[];
} {
  const isKnown = (change: TrendsStatusChange) =>
    change.previous !== "empty" && change.current !== "empty";
  const rankShift = (change: TrendsStatusChange) =>
    CANONICAL_STATUS_PRECEDENCE[change.current] - CANONICAL_STATUS_PRECEDENCE[change.previous];
  const known = statusChanges.filter(isKnown);
  return {
    improved: known.filter((change) => rankShift(change) < 0),
    worsened: known.filter((change) => rankShift(change) > 0),
    unknown: statusChanges.filter((change) => !isKnown(change)),
  };
}

export function summarizeTrendsChanges(history: HistoryForChanges): TrendsChanges {
  const latestIndex = history.periods.length - 1;
  const previousIndex = latestIndex - 1;
  if (previousIndex < 0) {
    return {
      improved: [],
      worsened: [],
      unknown: [],
      newRisks: [],
      otherNewRisks: 0,
      hasChanges: false,
    };
  }
  const { statusChanges, newRisks } = collectChanges(history.rows, previousIndex, latestIndex);
  const otherNewRisks = history.newRisksWithoutProduct[latestIndex] ?? 0;
  return {
    ...classifyStatusChanges(statusChanges),
    newRisks,
    otherNewRisks,
    hasChanges: statusChanges.length > 0 || newRisks.length > 0 || otherNewRisks > 0,
  };
}

type HistoryRow = TrafficLightHistoryOutput["rows"][number];

const PRIORITY = { worsened: 0, improved: 1, risks: 2, incomparable: 3, unchanged: 4 } as const;

function knownChangePriority(previous: CanonicalStatus, current: CanonicalStatus): number | null {
  if (previous === "empty" || current === "empty" || previous === current) return null;
  return CANONICAL_STATUS_PRECEDENCE[current] > CANONICAL_STATUS_PRECEDENCE[previous]
    ? PRIORITY.worsened
    : PRIORITY.improved;
}

function rowPriority(row: HistoryRow, latest: number): number {
  const previous = trafficLightToCanonical(row.statuses[latest - 1]);
  const current = trafficLightToCanonical(row.statuses[latest]);
  const changed = knownChangePriority(previous, current);
  if (changed !== null) return changed;
  if ((row.newRiskCounts[latest] ?? 0) > 0) return PRIORITY.risks;
  return previous === "empty" || current === "empty" ? PRIORITY.incomparable : PRIORITY.unchanged;
}

interface HistoryGroups {
  readonly attention: readonly HistoryRow[];
  readonly unchanged: readonly HistoryRow[];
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
  };
}
