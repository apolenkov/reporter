// Row-builders for saveSection's delete-recreate; load-bearing orchestration
// (FOR UPDATE, version CAS, comment reinsert, conflict/P2002) stays in the caller.
import type { Prisma } from "@prisma/client";
import { type AuthorReportSectionReadModel, recordIdSequence } from "@weeklyreport/shared";

import { ReportSectionDomainError } from "../../application/report-sections/report-sections.service";

type ProjectTrafficLight = "green" | "yellow" | "red" | null;

interface ProjectStatusRow {
  reportSectionId: string;
  projectId: string;
  status: ProjectTrafficLight;
  titleOverride: string | null;
  note: string | null;
}

export function toProjectStatusRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
): ProjectStatusRow[] {
  return [
    ...section.projects.map((p) => ({
      reportSectionId: sectionId,
      projectId: p.projectId,
      // A risk can raise the displayed light without changing the author's answer.
      status: p.reportedStatus === undefined ? p.trafficLight : p.reportedStatus,
      titleOverride: p.titleOverride ?? null,
      note: p.note ?? null,
    })),
    ...section.activities.map((activity) => ({
      reportSectionId: sectionId,
      projectId: activity.activityId,
      status: activity.status,
      titleOverride: activity.titleOverride ?? null,
      note: activity.note ?? null,
    })),
  ];
}

export function toStageStatusRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
): {
  reportSectionId: string;
  projectId: string;
  stageId: string;
  status: "green" | "yellow" | "red" | null;
}[] {
  return section.projects.flatMap((project) =>
    project.ownedStages.map((stage) => ({
      reportSectionId: sectionId,
      projectId: project.projectId,
      stageId: stage.stageId,
      status: stage.status ?? null,
    })),
  );
}

export function parentId(
  project: string | null | undefined,
  activity: string | null | undefined,
): string {
  if (project != null && activity == null) return project;
  if (activity != null && project == null) return activity;
  throw new Error("A record must have exactly one project or activity parent.");
}

interface ItemSaveRow {
  stageNames: string[];
  resolution?: Prisma.InputJsonValue;
  projectId: string;
  type: "current" | "next";
  text: string;
  tag: string;
  workflowStatus: "paused" | "planned" | "in_progress" | "postponed" | "done";
  carriedOver: boolean;
  priorityRank: number | null;
  pausedReason: string | null;
  nextStepText: string | null;
  stableId: string;
  reportSectionId: string;
}

type SectionItem = AuthorReportSectionReadModel["items"][number];

type ItemIdentity = Pick<ItemSaveRow, "reportSectionId" | "stableId" | "projectId">;

type ItemContent = Omit<ItemSaveRow, keyof ItemIdentity | "resolution" | "stageNames">;

function toItemIdentity(item: SectionItem, sectionId: string, stableId: string): ItemIdentity {
  return {
    // The DB mints the id — rows are recreated wholesale, so trusting a
    // client-supplied PK only risks a cross-section P2002 collision.
    reportSectionId: sectionId,
    stableId,
    projectId: parentId(item.projectId, item.activityId),
  };
}

function toItemContent(item: SectionItem): ItemContent {
  return {
    type: item.type,
    text: item.text,
    tag: item.tag,
    workflowStatus: item.workflowStatus,
    carriedOver: item.carriedOver,
    priorityRank: item.priorityRank ?? null,
    pausedReason: item.pausedReason ?? null,
    nextStepText: item.nextStepText ?? null,
  };
}

export function toItemRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
  options: {
    readonly resolutionByStableId?: ReadonlyMap<string, Prisma.InputJsonValue>;
    readonly nextId?: (index: number) => string;
  } = {},
): ItemSaveRow[] {
  const { resolutionByStableId, nextId = recordIdSequence(section) } = options;
  return section.items.map((item, index) => {
    const resolution =
      item.stableId === undefined ? undefined : resolutionByStableId?.get(item.stableId);
    return {
      ...toItemIdentity(item, sectionId, item.stableId ?? nextId(index)),
      ...toItemContent(item),
      // Ordinary writes cannot author resolution/history. The transaction passes
      // only authoritative JSON for an unchanged cancelled lineage.
      ...(resolution === undefined ? {} : { resolution }),
      stageNames: [...item.stageNames],
    };
  });
}

interface RiskSaveRow {
  projectId: string;
  risk: string;
  impact: string | null;
  mitigation: string | null;
  severity: "at-risk" | "blocked";
  stageNames: string[];
  stableId: string;
  reportSectionId: string;
}

export function toRiskRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
  nextId = recordIdSequence(section),
): RiskSaveRow[] {
  return section.risks.map((r, index) => ({
    reportSectionId: sectionId,
    stableId: r.stableId ?? nextId(section.items.length + index),
    projectId: parentId(r.projectId, r.activityId),
    risk: r.risk,
    impact: r.impact,
    mitigation: r.mitigation,
    severity: r.severity,
    stageNames: [...r.stageNames],
  }));
}

export function assertPersistableDecisionParents(
  decisions: readonly AuthorReportSectionReadModel["decisions"][number][],
): void {
  for (const decision of decisions) {
    const hasProduct = decision.productId != null;
    const hasActivity = decision.activityId != null;
    if (hasProduct === hasActivity) {
      throw new ReportSectionDomainError(
        "INVALID_DECISION_PARENT",
        "A decision must have exactly one parent — a product or an activity.",
      );
    }
  }
}

interface DecisionSaveRow {
  text: string;
  owner: string;
  deadline: Date | null;
  impact: string | null;
  resolvedAt: Date | null;
  stageNames: string[];
  projectId: string;
  stableId: string;
  reportSectionId: string;
}

export function toDecisionRows(
  decisions: readonly AuthorReportSectionReadModel["decisions"][number][],
  sectionId: string,
  nextId = recordIdSequence({ decisions }),
): DecisionSaveRow[] {
  return decisions.map((d, index) => ({
    reportSectionId: sectionId,
    stableId: d.stableId ?? nextId(index),
    text: d.text,
    owner: d.owner,
    deadline: d.deadline ?? null,
    impact: d.impact,
    resolvedAt: d.resolvedAt ?? null,
    stageNames: [...d.stageNames],
    projectId: parentId(d.productId, d.activityId),
  }));
}

// Runs inside the caller's open transaction so clear + createMany commit atomically.
export async function clearSectionChildRows(
  tx: Prisma.TransactionClient,
  sectionId: string,
): Promise<void> {
  await tx.projectStatus.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.stageStatus.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.item.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.risk.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.decision.deleteMany({ where: { reportSectionId: sectionId } });
}
