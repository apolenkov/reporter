import { sortByPriorityRank } from "../priority/priority-sort";
import type {
  StatusOverviewItem,
  StatusOverviewUnit,
} from "../status-overview-next-step/status-overview";
import type { PriorVerdictState } from "../status-overview-next-step/status-overview-verdict";

export interface StatusOverviewLineageRow {
  readonly key: string;
  readonly stableId: string | null;
  readonly last: StatusOverviewItem | null;
  readonly current: StatusOverviewItem | null;
  readonly next: StatusOverviewItem | null;
  readonly priorCommitment: StatusOverviewItem | null;
  readonly answerState: PriorVerdictState | null;
  readonly previousParent: string | null;
}

const slots = {
  last: "lastWeek",
  priorCommitment: "priorCommitments",
  current: "currentWeek",
  next: "nextWeek",
} as const;
type Slot = keyof typeof slots;

interface LineageTargets {
  readonly groups: Map<string, Map<string, StatusOverviewLineageRow[]>>;
  readonly destinations: Map<string, string>;
}

// The unit that plans each lineage this week or next.
function plannedDestinations(units: readonly StatusOverviewUnit[]): Map<string, string> {
  const planned = units.flatMap((unit) =>
    [...unit.columns.currentWeek.items, ...unit.columns.nextWeek.items].map((item) => ({
      stableId: item.stableId,
      key: unit.key,
    })),
  );
  const destinations = new Map<string, string>();
  for (const { stableId, key } of planned) {
    if (stableId && !destinations.has(stableId)) destinations.set(stableId, key);
  }
  return destinations;
}

function appendSlot(
  slot: Slot,
  units: readonly StatusOverviewUnit[],
  targets: LineageTargets,
): void {
  for (const unit of units)
    unit.columns[slots[slot]].items.forEach((item) => {
      appendOccurrence({ slot, unit, item }, targets);
    });
}

export function buildStatusOverviewLineage(
  units: readonly StatusOverviewUnit[],
): ReadonlyMap<string, readonly StatusOverviewLineageRow[]> {
  const destinations = plannedDestinations(units);
  const groups = new Map(
    units.map((unit) => [unit.key, new Map<string, StatusOverviewLineageRow[]>()]),
  );
  for (const slot of Object.keys(slots) as Slot[])
    appendSlot(slot, units, { groups, destinations });
  return new Map(
    [...groups].map(([key, group]) => [
      key,
      sortByPriorityRank([...group.values()].flat(), lineageOrderItem),
    ]),
  );
}

function lineageOrderItem(row: StatusOverviewLineageRow) {
  const primary = row.current ?? row.next ?? row.last ?? row.priorCommitment;
  return {
    priorityRank: primary?.priorityRank ?? null,
    stableId: row.stableId,
  };
}

function partnerSlot(slot: Slot): "last" | "current" | null {
  if (slot === "next") return "current";
  if (slot === "priorCommitment") return "last";
  return null;
}

function availableSlot(
  rows: readonly StatusOverviewLineageRow[],
  slot: Slot,
  item: StatusOverviewItem,
) {
  const partner = partnerSlot(slot);
  if (partner && item.recordId) {
    const related = rows.findIndex((row) => !row[slot] && row[partner]?.recordId === item.recordId);
    if (related !== -1) return related;
  }
  const empty = rows.findIndex((row) => !row[slot]);
  return empty === -1 ? rows.length : empty;
}

interface Occurrence {
  readonly slot: Slot;
  readonly unit: StatusOverviewUnit;
  readonly item: StatusOverviewItem;
}

function emptyRow(key: string, stableId: string | null): StatusOverviewLineageRow {
  return {
    key,
    stableId,
    last: null,
    current: null,
    next: null,
    priorCommitment: null,
    answerState: null,
    previousParent: null,
  };
}

function placedRow(
  row: StatusOverviewLineageRow,
  { slot, unit, item }: Occurrence,
  destination: string,
): StatusOverviewLineageRow {
  return {
    ...row,
    [slot]: item,
    answerState: slot === "priorCommitment" ? (item.verdict ?? null) : row.answerState,
    previousParent: slot === "last" && unit.key !== destination ? unit.name : row.previousParent,
  };
}

function appendOccurrence(occurrence: Occurrence, { groups, destinations }: LineageTargets) {
  const { slot, unit, item } = occurrence;
  const historical = slot === "last" || slot === "priorCommitment";
  const destination =
    (historical && item.stableId ? destinations.get(item.stableId) : null) ?? unit.key;
  const group = groups.get(destination);
  if (!group) return;
  const identity =
    item.stableId ?? `${unit.key}:${historical ? "prior" : "record"}:${item.recordId ?? item.key}`;
  const matches = group.get(identity) ?? [];
  const index = availableSlot(matches, slot, item);
  const row =
    matches[index] ??
    emptyRow(
      index ? `${identity}:${slot}:${item.recordId ?? item.key}:${index}` : identity,
      item.stableId,
    );
  matches[index] = placedRow(row, occurrence, destination);
  group.set(identity, matches);
}

function pendingRows(lineage: ReturnType<typeof buildStatusOverviewLineage>) {
  return [...lineage.values()]
    .flat()
    .filter((row) => !row.current && !row.next && row.answerState === "pending");
}

export function countPendingPlans(lineage: ReturnType<typeof buildStatusOverviewLineage>): number {
  return pendingRows(lineage).length;
}

export function planOutcomeId(item: Pick<StatusOverviewItem, "recordId" | "key">): string {
  return `plan-outcome:${item.recordId ?? item.key}`;
}

export function overviewStatusControlId(item: StatusOverviewItem): string {
  const action = item.needsConfirmation ? "confirm" : "edit";
  return `${action}:${item.source}:${item.stableId ?? item.key}`;
}

export function firstPendingOutcomeId(
  lineage: ReturnType<typeof buildStatusOverviewLineage>,
): string | undefined {
  const plan = pendingRows(lineage)[0]?.priorCommitment;
  return plan ? planOutcomeId(plan) : undefined;
}
