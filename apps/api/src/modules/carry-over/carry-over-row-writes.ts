import type { Prisma } from "@prisma/client";
import {
  type CarryOverRecord,
  recordIdSequence,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import { ReportSectionNotFoundError } from "../report-sections/index.js";
import type { SourceDecision, SourceItem } from "./carry-over-clones";
import { isParentCarryable, type SectionParentIds, targetParentIds } from "./carry-over-plan";

// Planned targets can vanish between the service precheck and this locked
// re-read; surface the typed missing-resource error, not a generic 500.
export function requirePrimaryTargetSection(
  targetSections: readonly ReportSectionReadModel[],
): ReportSectionReadModel {
  const [primary] = targetSections;
  if (primary === undefined) {
    throw new ReportSectionNotFoundError("Carry-over target section no longer exists.");
  }
  return primary;
}

interface LockedMergeScope {
  readonly records: readonly CarryOverRecord[];
  readonly parentIds: SectionParentIds;
}

function lineageKeys(
  rows: readonly { readonly id?: string | undefined; readonly stableId?: string | undefined }[],
): Set<string> {
  return new Set(
    rows.flatMap((row) => {
      const key = row.stableId ?? row.id;
      return key === undefined ? [] : [key];
    }),
  );
}

// Takes the key, so a later planned row of the same lineage is rejected.
function claimLineageKey(takenKeys: Set<string>, key: string): boolean {
  if (takenKeys.has(key)) return false;
  takenKeys.add(key);
  return true;
}

function selectAddableItems(
  currentItems: readonly SourceItem[],
  plannedItems: readonly SourceItem[],
  { records, parentIds }: LockedMergeScope,
): SourceItem[] {
  const plannedTargetItemIds = new Set(
    records.flatMap((record) => (record.targetItemId === null ? [] : [record.targetItemId])),
  );
  const takenKeys = lineageKeys(currentItems);
  return plannedItems.filter((item) => {
    if (
      !item.carriedOver ||
      item.id === undefined ||
      !plannedTargetItemIds.has(item.id) ||
      !isParentCarryable(item.projectId, item.activityId, parentIds)
    ) {
      return false;
    }
    return claimLineageKey(takenKeys, item.stableId ?? item.id);
  });
}

function selectAddableDecisions(
  currentDecisions: readonly SourceDecision[],
  plannedDecisions: readonly SourceDecision[],
  { records, parentIds }: LockedMergeScope,
): SourceDecision[] {
  const plannedTargetDecisionIds = new Set(
    records.flatMap((record) =>
      record.targetDecisionId === null ? [] : [record.targetDecisionId],
    ),
  );
  const takenKeys = lineageKeys(currentDecisions);
  return plannedDecisions.filter((decision) => {
    if (
      decision.id === undefined ||
      !plannedTargetDecisionIds.has(decision.id) ||
      (decision.resolvedAt !== null && decision.resolvedAt !== undefined) ||
      !isParentCarryable(decision.productId, decision.activityId, parentIds)
    ) {
      return false;
    }
    return claimLineageKey(takenKeys, decision.stableId ?? decision.id);
  });
}

export function mergePlannedCarriedRows(
  current: ReportSectionReadModel,
  planned: ReportSectionReadModel | undefined,
  records: readonly CarryOverRecord[],
): ReportSectionReadModel {
  if (planned === undefined) return current;

  // The plan also contains its pre-transaction target snapshot. Record target
  // ids identify the clones this execution may add after the locked re-read.
  // The plan-time parent check ran on that snapshot; the locked re-read is
  // authoritative. A product or activity detached in between leaves the clone
  // ineligible — current rows are never membership-filtered.
  const scope = { records, parentIds: targetParentIds(current) };

  return {
    ...current,
    items: [...current.items, ...selectAddableItems(current.items, planned.items, scope)],
    decisions: [
      ...current.decisions,
      ...selectAddableDecisions(current.decisions, planned.decisions, scope),
    ],
  };
}

// skipDuplicates on stableId unique — defense-in-depth if lineage filter races.
// Keep the established deterministic item-then-decision write order; both
// passes report the database's actual inserted-row count.
export async function persistCarriedRowsForSection(
  tx: Prisma.TransactionClient,
  targetSection: ReportSectionReadModel,
): Promise<{ insertedItems: number; insertedDecisions: number }> {
  const insertedItems = await insertCarriedItems(tx, targetSection);
  const insertedDecisions = await insertCarriedDecisions(tx, targetSection);
  return { insertedItems, insertedDecisions };
}

function carriedItemData(item: SourceItem, reportSectionId: string): Prisma.ItemCreateManyInput {
  return {
    ...(item.id === undefined ? {} : { id: item.id }),
    // Item replay defense relies on the non-null stableId unique index;
    // decisions use the same durable lineage key below.
    stableId: requireStableItemId(item.stableId),
    reportSectionId,
    // XOR parent preserved onto the clone (product FK null for an
    // activity-parented carried item).
    projectId: item.projectId ?? null,
    activityId: item.activityId ?? null,
    type: item.type,
    text: item.text,
    tag: item.tag,
    workflowStatus: item.workflowStatus,
    carriedOver: true,
    priorityRank: item.priorityRank ?? null,
    pausedReason: item.pausedReason ?? null,
    nextStepText: item.nextStepText ?? null,
    stageNames: [...item.stageNames],
  };
}

async function insertCarriedItems(
  tx: Prisma.TransactionClient,
  targetSection: ReportSectionReadModel,
): Promise<number> {
  const carriedItems = targetSection.items.filter((i) => i.carriedOver);
  if (carriedItems.length === 0) return 0;

  const result = await tx.item.createMany({
    data: carriedItems.map((i) => carriedItemData(i, targetSection.reportSectionId)),
    skipDuplicates: true,
  });
  return result.count;
}

async function selectUnwrittenDecisions(
  tx: Prisma.TransactionClient,
  targetSection: ReportSectionReadModel,
): Promise<SourceDecision[]> {
  const carriedDecisions = targetSection.decisions.filter((d) => !d.resolvedAt);
  const existingDecisionKeys = new Set(
    (
      await tx.decision.findMany({
        where: { reportSectionId: targetSection.reportSectionId },
        select: { id: true, stableId: true },
      })
    ).map((d) => d.stableId),
  );

  return carriedDecisions.filter((d) => {
    const key = d.stableId ?? d.id;
    return key !== undefined && !existingDecisionKeys.has(key);
  });
}

function carriedDecisionData(
  decision: SourceDecision,
  reportSectionId: string,
  stableId: string,
): Prisma.DecisionCreateManyInput {
  return {
    ...(decision.id === undefined ? {} : { id: decision.id }),
    // Carry the source decision's durable lineage key onto the clone
    // (cloneUnresolvedDecision assigns stableId explicitly).
    stableId,
    reportSectionId,
    text: decision.text,
    owner: decision.owner,
    deadline: decision.deadline ?? null,
    impact: decision.impact,
    resolvedAt: decision.resolvedAt ?? null,
    stageNames: [...decision.stageNames],
    // XOR parent preserved (product FK null for the activity case).
    productId: decision.productId ?? null,
    activityId: decision.activityId ?? null,
  };
}

async function insertCarriedDecisions(
  tx: Prisma.TransactionClient,
  targetSection: ReportSectionReadModel,
): Promise<number> {
  const newDecisions = await selectUnwrittenDecisions(tx, targetSection);
  if (newDecisions.length === 0) return 0;

  // The DB CHECK guarantees exactly one parent (product XOR activity); a
  // decision with neither cannot persist — fail loud, never drop it silently.
  const malformedDecision = newDecisions.find((d) => d.productId == null && d.activityId == null);
  if (malformedDecision !== undefined) {
    throw new Error("Cannot persist a carried decision without a product or activity parent.");
  }

  const nextId = recordIdSequence(targetSection);
  const result = await tx.decision.createMany({
    data: newDecisions.map((d, index) =>
      carriedDecisionData(d, targetSection.reportSectionId, d.stableId ?? nextId(index)),
    ),
    skipDuplicates: true,
  });
  return result.count;
}

function requireStableItemId(stableId: string | undefined): string {
  if (stableId === undefined) {
    throw new Error("Cannot persist a carried item without its stable lineage id.");
  }
  return stableId;
}
