// Pure row-mappers and predicates behind
// LeadFormPrismaRepository.fillFromSection. No Prisma import: these build the
// plain createMany payloads and the carry/remap decisions, leaving the
// transaction/lock-order/CAS/P2002 handling in the repository method.
import { isCompleteDecision, isCompleteRisk } from "@weeklyreport/shared";

// Fill From maps copied next-period suggestions into current work.
export function remapNextToCurrentStatus<WF extends string>(status: WF): WF | "in_progress" {
  return status === "planned" || status === "postponed" ? "in_progress" : status;
}

// A fill must not reintroduce an object outside the target section.
export function isCarryable(
  row: { projectId: string },
  targetProjectIds: ReadonlySet<string>,
): boolean {
  return targetProjectIds.has(row.projectId);
}

// An incomplete risk or decision is its author's private draft of the source
// week: Fill From never copies it, whatever the target holds. The source keeps it.
export function carryableRisks<
  T extends {
    projectId: string;
    impact: string | null;
    mitigation: string | null;
  },
>(
  rows: readonly T[],
  targetProjectIds: ReadonlySet<string>,
): (T & { readonly impact: string; readonly mitigation: string })[] {
  return rows.filter(isCompleteRisk).filter((row) => isCarryable(row, targetProjectIds));
}

export function carryableDecisions<T extends { projectId: string; impact: string | null }>(
  rows: readonly T[],
  targetProjectIds: ReadonlySet<string>,
): (T & { readonly impact: string })[] {
  return rows.filter(isCompleteDecision).filter((row) => isCarryable(row, targetProjectIds));
}

interface SourceItem<WF extends string> {
  readonly projectId: string;
  readonly text: string;
  readonly tag: string;
  readonly workflowStatus: WF;
  readonly pausedReason: string | null;
  readonly stageNames: string[];
}

interface FilledItemRow<WF extends string> {
  reportSectionId: string;
  projectId: string;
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
  readonly projectId: string;
  readonly risk: string;
  readonly impact: string;
  readonly mitigation: string;
  readonly severity: string;
  readonly stageNames: string[];
}

interface FilledRiskRow {
  reportSectionId: string;
  projectId: string;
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
  readonly projectId: string;
}

interface FilledDecisionRow {
  reportSectionId: string;
  text: string;
  owner: string;
  deadline: Date | null;
  impact: string;
  resolvedAt: Date | null;
  stageNames: string[];
  projectId: string;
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
    projectId: d.projectId,
  }));
}
