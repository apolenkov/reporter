// Row-builders for saveSection's delete-recreate; load-bearing orchestration
// (FOR UPDATE, version CAS, comment reinsert, conflict/P2002) stays in the caller.
import type { Prisma } from "@prisma/client";
import type { AuthorReportSectionReadModel } from "@weeklyreport/shared";

import { ReportSectionDomainError } from "../../application/report-sections/report-sections.service";

type ProjectTrafficLight = "green" | "yellow" | "red" | null;

interface ProjectStatusRow {
  reportSectionId: string;
  projectId: string;
  status: ProjectTrafficLight;
}

export function toProjectStatusRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
): ProjectStatusRow[] {
  return section.projects.map((p) => ({
    reportSectionId: sectionId,
    projectId: p.projectId,
    status: p.trafficLight,
  }));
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

export function toActivityStatusRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
): {
  reportSectionId: string;
  activityId: string;
  status: "green" | "yellow" | "red" | null;
  titleOverride: string | null;
  note: string | null;
}[] {
  return section.activities.map((activity) => ({
    reportSectionId: sectionId,
    activityId: activity.activityId,
    status: activity.status,
    titleOverride: activity.titleOverride ?? null,
    note: activity.note ?? null,
  }));
}

interface ItemSaveRow {
  stageNames: string[];
  resolution?: Prisma.InputJsonValue;
  projectId: string | null;
  activityId: string | null;
  type: "current" | "next";
  text: string;
  tag: string;
  workflowStatus: "paused" | "planned" | "in_progress" | "postponed" | "done";
  carriedOver: boolean;
  priorityRank: number | null;
  pausedReason: string | null;
  nextStepText: string | null;
  stableId?: string;
  reportSectionId: string;
}

type SectionItem = AuthorReportSectionReadModel["items"][number];

type ItemIdentity = Pick<ItemSaveRow, "reportSectionId" | "stableId" | "projectId" | "activityId">;

type ItemContent = Omit<ItemSaveRow, keyof ItemIdentity | "resolution" | "stageNames">;

function toItemIdentity(item: SectionItem, sectionId: string): ItemIdentity {
  return {
    // The DB mints the id — rows are recreated wholesale, so trusting a
    // client-supplied PK only risks a cross-section P2002 collision.
    reportSectionId: sectionId,
    // Preserve the durable lineage key through the recreate. Undefined for a
    // brand-new record → omitted so the `@default(uuid())` mints one; never
    // `?? null` (the column is NOT NULL).
    ...(item.stableId === undefined ? {} : { stableId: item.stableId }),
    // XOR parent: product-parented rows write projectId; activity-parented rows
    // write activityId (product FK null). The hand-written CHECK is the
    // backstop; the write schema already enforced XOR.
    projectId: item.projectId ?? null,
    activityId: item.activityId ?? null,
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
  resolutionByStableId: ReadonlyMap<string, Prisma.InputJsonValue> = new Map(),
): ItemSaveRow[] {
  return section.items.map((item) => {
    const resolution =
      item.stableId === undefined ? undefined : resolutionByStableId.get(item.stableId);
    return {
      ...toItemIdentity(item, sectionId),
      ...toItemContent(item),
      // Ordinary writes cannot author resolution/history. The transaction passes
      // only authoritative JSON for an unchanged cancelled lineage.
      ...(resolution === undefined ? {} : { resolution }),
      stageNames: [...item.stageNames],
    };
  });
}

interface RiskSaveRow {
  projectId: string | null;
  activityId: string | null;
  risk: string;
  impact: string | null;
  mitigation: string | null;
  severity: "at-risk" | "blocked";
  stageNames: string[];
  stableId?: string;
  reportSectionId: string;
}

export function toRiskRows(
  section: AuthorReportSectionReadModel,
  sectionId: string,
): RiskSaveRow[] {
  return section.risks.map((r) => ({
    reportSectionId: sectionId,
    // Preserve the durable lineage key (see items above).
    ...(r.stableId === undefined ? {} : { stableId: r.stableId }),
    // XOR parent (see items above).
    projectId: r.projectId ?? null,
    activityId: r.activityId ?? null,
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
  productId: string | null;
  activityId: string | null;
  stableId?: string;
  reportSectionId: string;
}

export function toDecisionRows(
  decisions: readonly AuthorReportSectionReadModel["decisions"][number][],
  sectionId: string,
): DecisionSaveRow[] {
  return decisions.map((d) => ({
    reportSectionId: sectionId,
    // Preserve the durable lineage key (see items above).
    ...(d.stableId === undefined ? {} : { stableId: d.stableId }),
    text: d.text,
    owner: d.owner,
    deadline: d.deadline ?? null,
    impact: d.impact,
    resolvedAt: d.resolvedAt ?? null,
    stageNames: [...d.stageNames],
    // XOR parent (product FK null for the activity case).
    productId: d.productId ?? null,
    activityId: d.activityId ?? null,
  }));
}

// Runs inside the caller's open transaction so clear + createMany commit atomically.
export async function clearSectionChildRows(
  tx: Prisma.TransactionClient,
  sectionId: string,
): Promise<void> {
  await tx.projectStatus.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.stageStatus.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.activityStatus.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.item.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.risk.deleteMany({ where: { reportSectionId: sectionId } });
  await tx.decision.deleteMany({ where: { reportSectionId: sectionId } });
}
