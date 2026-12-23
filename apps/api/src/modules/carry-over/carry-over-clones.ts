import {
  type CarryOverRecord,
  carryOverRecordSchema,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

export type SourceItem = ReportSectionReadModel["items"][number];
export type SourceDecision = ReportSectionReadModel["decisions"][number];

export interface CarryOverContext {
  readonly sourceReportId: string;
  readonly targetReportId: string;
  readonly carriedAt: Date;
}

type CarriedRowLink = Pick<
  CarryOverRecord,
  "sourceItemId" | "targetItemId" | "sourceDecisionId" | "targetDecisionId"
>;

function buildCarriedRecord(
  { sourceReportId, targetReportId, carriedAt }: CarryOverContext,
  link: CarriedRowLink,
): CarryOverRecord {
  return carryOverRecordSchema.parse({
    id: crypto.randomUUID(),
    sourceReportId,
    targetReportId,
    ...link,
    status: "completed",
    carriedAt,
  });
}

// Explicit write fields only: the read model's comments, resolution and
// outcomeHistory extras are dead data past this boundary.
function projectCarriedItem(item: SourceItem, targetItemId: string): SourceItem {
  return {
    id: targetItemId,
    stableId: item.stableId,
    projectId: item.projectId,
    activityId: item.activityId,
    type: "current",
    // Legacy next-period plans keep their text. A current-period result
    // consumes its explicit next-period commitment as the new text.
    text: item.type === "current" && item.nextStepText?.trim() ? item.nextStepText : item.text,
    tag: item.tag,
    // An explicit commitment restarts as planned — entering a new period
    // must not claim that work has already started. A bare Current
    // in-progress continues in progress; the carriedOver marker, not a
    // status rewrite, records that the occurrence is unconfirmed.
    workflowStatus:
      item.type === "current" && !item.nextStepText?.trim() ? "in_progress" : "planned",
    carriedOver: true,
    // Keep priorityRank; resetting would force re-prioritize every boundary.
    priorityRank: item.priorityRank,
    pausedReason: null,
    nextStepText: null,
    stageNames: item.stageNames,
  };
}

export function cloneCarriedItem(
  item: SourceItem,
  context: CarryOverContext,
): {
  item: SourceItem;
  record: CarryOverRecord;
} {
  const targetItemId = crypto.randomUUID();

  return {
    item: projectCarriedItem(item, targetItemId),
    record: buildCarriedRecord(context, {
      sourceItemId: item.id ?? null,
      targetItemId,
      sourceDecisionId: null,
      targetDecisionId: null,
    }),
  };
}

// Same projection boundary: read-model comments never reach the write side.
function projectCarriedDecision(
  decision: SourceDecision,
  targetDecisionId: string,
): SourceDecision {
  return {
    id: targetDecisionId,
    stableId: decision.stableId,
    text: decision.text,
    owner: decision.owner,
    deadline: decision.deadline,
    impact: decision.impact,
    resolvedAt: null,
    stageNames: decision.stageNames,
    productId: decision.productId,
    activityId: decision.activityId,
  };
}

export function cloneUnresolvedDecision(
  decision: SourceDecision,
  context: CarryOverContext,
): {
  decision: SourceDecision;
  record: CarryOverRecord;
} {
  const targetDecisionId = crypto.randomUUID();

  return {
    decision: projectCarriedDecision(decision, targetDecisionId),
    record: buildCarriedRecord(context, {
      sourceItemId: null,
      targetItemId: null,
      sourceDecisionId: decision.id ?? null,
      targetDecisionId,
    }),
  };
}
