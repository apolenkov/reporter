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
