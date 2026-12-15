// Pure row-mappers and predicates behind
// LeadFormPrismaRepository.fillFromSection. No Prisma import: these build the
// plain createMany payloads and the carry/remap decisions, leaving the
// transaction/lock-order/CAS/P2002 handling in the repository method.
import { isCompleteDecision, isCompleteRisk } from "@weeklyreport/shared";

// Fill From maps copied next-period suggestions into current work.
export function remapNextToCurrentStatus<WF extends string>(status: WF): WF | "in_progress" {
  return status === "planned" || status === "postponed" ? "in_progress" : status;
}

// Carry only if product-parented or activity still on target (XOR CHECK).
export function isCarryable(
  row: { activityId: string | null },
  targetActivityIds: ReadonlySet<string>,
): boolean {
  return row.activityId === null || targetActivityIds.has(row.activityId);
}

// An incomplete risk or decision is its author's private draft of the source
// week: Fill From never copies it, whatever the target holds. The source keeps it.
export function carryableRisks<
  T extends {
    activityId: string | null;
    impact: string | null;
    mitigation: string | null;
  },
>(
  rows: readonly T[],
  targetActivityIds: ReadonlySet<string>,
): (T & { readonly impact: string; readonly mitigation: string })[] {
  return rows.filter(isCompleteRisk).filter((row) => isCarryable(row, targetActivityIds));
}

export function carryableDecisions<T extends { activityId: string | null; impact: string | null }>(
  rows: readonly T[],
  targetActivityIds: ReadonlySet<string>,
): (T & { readonly impact: string })[] {
  return rows.filter(isCompleteDecision).filter((row) => isCarryable(row, targetActivityIds));
}

interface SourceItem<WF extends string> {
  readonly projectId: string | null;
  readonly activityId: string | null;
  readonly text: string;
  readonly tag: string;
  readonly workflowStatus: WF;
  readonly pausedReason: string | null;
  readonly stageNames: string[];
}

interface FilledItemRow<WF extends string> {
  reportSectionId: string;
  projectId: string | null;
  activityId: string | null;
  type: "current";
  text: string;
  tag: string;
  workflowStatus: "in_progress" | WF;
  pausedReason: string | null;
  carriedOver: boolean;
  stageNames: string[];
}

export function toFilledItemRows<WF extends string>(
  sourceRows: readonly SourceItem<WF>[],
  targetSectionId: string,
): FilledItemRow<WF>[] {
  return sourceRows.map((i) => ({
    reportSectionId: targetSectionId,
    projectId: i.projectId,
    activityId: i.activityId,
    type: "current" as const,
    text: i.text,
    tag: i.tag,
    workflowStatus: remapNextToCurrentStatus(i.workflowStatus),
    pausedReason: i.pausedReason,
    carriedOver: false,
    stageNames: i.stageNames,
  }));
}

interface SourceRisk {
  readonly projectId: string | null;
  readonly activityId: string | null;
  readonly risk: string;
  readonly impact: string;
  readonly mitigation: string;
  readonly severity: string;
  readonly stageNames: string[];
}

interface FilledRiskRow {
  reportSectionId: string;
  projectId: string | null;
  activityId: string | null;
  risk: string;
  impact: string;
  mitigation: string;
  severity: string;
  stageNames: string[];
}

export function toFilledRiskRows(
  sourceRows: readonly SourceRisk[],
  targetSectionId: string,
): FilledRiskRow[] {
  return sourceRows.map((r) => ({
    reportSectionId: targetSectionId,
    projectId: r.projectId,
    activityId: r.activityId,
    risk: r.risk,
    impact: r.impact,
    mitigation: r.mitigation,
    severity: r.severity,
    stageNames: r.stageNames,
  }));
}

interface SourceDecision {
  readonly text: string;
  readonly owner: string;
  readonly deadline: Date | null;
  readonly impact: string;
  readonly resolvedAt: Date | null;
  readonly stageNames: string[];
  readonly productId: string | null;
  readonly activityId: string | null;
}

interface FilledDecisionRow {
  reportSectionId: string;
  text: string;
  owner: string;
  deadline: Date | null;
  impact: string;
  resolvedAt: Date | null;
  stageNames: string[];
  productId: string | null;
  activityId: string | null;
}

export function toFilledDecisionRows(
  sourceRows: readonly SourceDecision[],
  targetSectionId: string,
): FilledDecisionRow[] {
  return sourceRows.map((d) => ({
    reportSectionId: targetSectionId,
    text: d.text,
    owner: d.owner,
    deadline: d.deadline,
    impact: d.impact,
    resolvedAt: d.resolvedAt,
    stageNames: d.stageNames,
    productId: d.productId,
    activityId: d.activityId,
  }));
}
