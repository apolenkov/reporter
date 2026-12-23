import {
  type CarryOverExecution,
  carryOverExecutionSchema,
  type CarryOverRecord,
  type ReportSectionReadModel,
  reportSectionReadModelSchema,
} from "@weeklyreport/shared";

import {
  type CarryOverContext,
  cloneCarriedItem,
  cloneUnresolvedDecision,
  type SourceDecision,
  type SourceItem,
} from "./carry-over-clones";

export interface CarriedAuthorEntry {
  readonly authorId: string;
  readonly items: readonly { item: SourceItem; record: CarryOverRecord }[];
  readonly decisions: readonly {
    decision: SourceDecision;
    record: CarryOverRecord;
  }[];
}

export interface MatchedCarryOverSection {
  readonly authorId: string;
  readonly sourceSection: ReportSectionReadModel;
  readonly targetSection: ReportSectionReadModel;
}

export interface SectionParentIds {
  readonly projectIds: ReadonlySet<string>;
  readonly activityIds: ReadonlySet<string>;
}

// A carried record must keep a valid target parent. A product/activity which
// is no longer attached to the target section cannot receive carried work.
export function isParentCarryable(
  productId: string | null | undefined,
  activityId: string | null | undefined,
  targetIds: SectionParentIds,
): boolean {
  if (productId != null) {
    return targetIds.projectIds.has(productId);
  }
  return activityId != null && targetIds.activityIds.has(activityId);
}

export function targetParentIds(targetSection: ReportSectionReadModel): SectionParentIds {
  return {
    projectIds: new Set(targetSection.projects.map((project) => project.projectId)),
    activityIds: new Set(targetSection.activities.map((activity) => activity.activityId)),
  };
}

// Lineages the target already holds — skipping them keeps counts accurate and
// avoids silent skipDuplicates / P2002 misread as a dedupe race.
function stableIdSet(
  records: readonly {
    readonly stableId?: string | null | undefined;
  }[],
): ReadonlySet<string> {
  return new Set(records.flatMap((record) => (record.stableId ? [record.stableId] : [])));
}

// An explicit next-period commitment: a Next plan not already carried, or a
// Current item holding a nonblank nextStepText.
function isExplicitCommitment(item: SourceItem): boolean {
  return (
    (item.type === "next" && !item.carriedOver) ||
    (item.type === "current" && Boolean(item.nextStepText?.trim()))
  );
}

// The fallback continuation: a Current item still in progress with no
// explicit commitment.
function isContinuation(item: SourceItem): boolean {
  return item.type === "current" && item.workflowStatus === "in_progress";
}

function isEligibleItemForTarget(item: SourceItem, targetIds: SectionParentIds): boolean {
  return (
    (isExplicitCommitment(item) || isContinuation(item)) &&
    // Finished work is closed; postponed work was explicitly pushed beyond
    // this period — the lead re-plans it by hand, never auto.
    item.workflowStatus !== "done" &&
    item.workflowStatus !== "postponed" &&
    item.workflowStatus !== "paused" &&
    item.resolution == null &&
    isParentCarryable(item.projectId, item.activityId, targetIds)
  );
}

function isCarryableItem(
  item: SourceItem,
  targetIds: SectionParentIds,
  targetItemLineage: ReadonlySet<string>,
): boolean {
  return (
    isEligibleItemForTarget(item, targetIds) &&
    !(item.stableId !== undefined && targetItemLineage.has(item.stableId))
  );
}

// At most one active target per lineage, independent of source order: the
// first explicit commitment wins; only without one does the first in-progress
// continuation carry. Occurrences without a stableId are singleton lineages.
function selectRolloverItems(
  items: readonly SourceItem[],
  targetIds: SectionParentIds,
  targetItemLineage: ReadonlySet<string>,
): SourceItem[] {
  const lineages = new Map<string | SourceItem, SourceItem[]>();
  const addItem = (item: SourceItem): void => {
    if (!isCarryableItem(item, targetIds, targetItemLineage)) return;
    const key = item.stableId ?? item;
    const lineage = lineages.get(key);
    if (lineage === undefined) {
      lineages.set(key, [item]);
    } else {
      lineage.push(item);
    }
  };
  for (const item of items) {
    addItem(item);
  }
  const selected: SourceItem[] = [];
  for (const lineage of lineages.values()) {
    const winner = lineage.find(isExplicitCommitment) ?? lineage.find(isContinuation);
    if (winner !== undefined) {
      selected.push(winner);
    }
  }
  return selected;
}

function isEligibleDecisionForTarget(
  decision: SourceDecision,
  targetIds: SectionParentIds,
): boolean {
  return (
    !decision.resolvedAt && isParentCarryable(decision.productId, decision.activityId, targetIds)
  );
}

function isCarryableDecision(
  decision: SourceDecision,
  targetIds: SectionParentIds,
  targetDecisionLineage: ReadonlySet<string>,
): boolean {
  return (
    isEligibleDecisionForTarget(decision, targetIds) &&
    !(decision.stableId !== undefined && targetDecisionLineage.has(decision.stableId))
  );
}

export function hasPreDedupeEligibleWork(
  sourceSection: ReportSectionReadModel,
  targetSection: ReportSectionReadModel,
): boolean {
  const targetIds = targetParentIds(targetSection);
  return (
    sourceSection.items.some((item) => isEligibleItemForTarget(item, targetIds)) ||
    sourceSection.decisions.some((decision) => isEligibleDecisionForTarget(decision, targetIds))
  );
}

export function matchCarryOverSections(
  sourceSections: readonly ReportSectionReadModel[],
  targetSections: readonly ReportSectionReadModel[],
): MatchedCarryOverSection[] {
  const targetByAuthor = new Map(
    targetSections.map((target) => [target.authorId, target] as const),
  );
  return sourceSections.flatMap((sourceSection) => {
    const targetSection = targetByAuthor.get(sourceSection.authorId);
    return targetSection
      ? [{ authorId: sourceSection.authorId, sourceSection, targetSection }]
      : [];
  });
}

function carryEntryForAuthor(
  sourceSection: ReportSectionReadModel,
  targetSection: ReportSectionReadModel,
  context: CarryOverContext,
): CarriedAuthorEntry {
  // Records can only carry into parents attached to this target section.
  const targetIds = targetParentIds(targetSection);
  const targetItemLineage = stableIdSet(targetSection.items);
  const targetDecisionLineage = stableIdSet(targetSection.decisions);

  return {
    authorId: targetSection.authorId,
    items: selectRolloverItems(sourceSection.items, targetIds, targetItemLineage).map((item) =>
      cloneCarriedItem(item, context),
    ),
    decisions: sourceSection.decisions
      .filter((decision) => isCarryableDecision(decision, targetIds, targetDecisionLineage))
      .map((decision) => cloneUnresolvedDecision(decision, context)),
  };
}

// Only authors with a target section; every carried record needs a target parent.
export function planCarriedEntries(
  sourceSections: readonly ReportSectionReadModel[],
  targetSections: readonly ReportSectionReadModel[],
  context: CarryOverContext,
): CarriedAuthorEntry[] {
  return matchCarryOverSections(sourceSections, targetSections).map(
    ({ sourceSection, targetSection }) =>
      carryEntryForAuthor(sourceSection, targetSection, context),
  );
}

// Merge carried rows into every matched target section (not just the first),
// so the repository persists each lead's carried items/decisions.
export function mergeCarriedIntoTargets(
  targetSections: readonly ReportSectionReadModel[],
  carriedByAuthor: readonly CarriedAuthorEntry[],
): ReportSectionReadModel[] {
  return targetSections.map((targetSection) => {
    const carried = carriedByAuthor.find((entry) => entry.authorId === targetSection.authorId);
    if (!carried) {
      return targetSection;
    }
    return reportSectionReadModelSchema.parse({
      ...targetSection,
      items: [...targetSection.items, ...carried.items.map((entry) => entry.item)],
      decisions: [...targetSection.decisions, ...carried.decisions.map((entry) => entry.decision)],
    });
  });
}

export function carriedCounts(entries: readonly CarriedAuthorEntry[]): {
  items: number;
  decisions: number;
} {
  return {
    items: entries.reduce((total, entry) => total + entry.items.length, 0),
    decisions: entries.reduce((total, entry) => total + entry.decisions.length, 0),
  };
}

export function collectCarryOverRecords(entries: readonly CarriedAuthorEntry[]): CarryOverRecord[] {
  return [
    ...entries.flatMap((entry) => entry.items.map((carried) => carried.record)),
    ...entries.flatMap((entry) => entry.decisions.map((carried) => carried.record)),
  ];
}

// Allocate a fresh execution identity while using the caller's timestamp.
export function buildCarryOverExecution(input: {
  sourceReportId: string;
  targetReportId: string;
  dedupeKey: string;
  carriedItemCount: number;
  carriedDecisionCount: number;
  now: Date;
}): CarryOverExecution {
  const { now, ...executionInput } = input;
  return carryOverExecutionSchema.parse({
    id: crypto.randomUUID(),
    ...executionInput,
    status: "completed",
    startedAt: now,
    completedAt: now,
  });
}
