import {
  type AuthorReportSectionReadModel,
  authorReportSectionReadModelSchema,
  compareReportRecords,
  deriveProductStatus,
  type ReportSectionReadModel,
  reportSectionReadModelSchema,
  type RiskSeverity,
} from "@weeklyreport/shared";

import { toCompleteSectionRow } from "./mappers/report-sections.complete-projection.js";
import {
  toDecisionViews,
  toItemViews,
  toReviewViews,
  toRiskViews,
} from "./mappers/report-sections.record-views.js";
import type { PrismaReportSectionWithRelations as SectionRow } from "./report-sections.include.js";
import {
  asTraffic,
  deriveActivityStatus,
} from "./report-sections/report-sections.status-derivation.js";

type StageAssignmentRow = SectionRow["author"]["stageAssignments"][number];
type SectionRisks = SectionRow["risks"];

interface AuthorProjectGroup {
  readonly project: StageAssignmentRow["project"];
  readonly assignments: readonly StageAssignmentRow[];
}
type OwnedProjects = ReadonlyMap<string, AuthorProjectGroup>;

// Lookups shared by every project view, resolved once per section.
interface ProjectViewContext {
  readonly stageStatusByKey: ReadonlyMap<string, string | null>;
  // Keep the section risk set here; deriveProductStatus owns the projectId
  // filter when deriving each product's status.
  readonly sectionRisks: SectionRisks;
}

// Group author assignments by projectId; stageSet comes from full product set.
function groupAuthorAssignmentsByProject(
  stageAssignments: SectionRow["author"]["stageAssignments"],
): OwnedProjects {
  const active = stageAssignments.filter((a) => !a.project.archived);
  return new Map(
    [...Map.groupBy(active, (assignment) => assignment.projectId)].flatMap(
      ([projectId, assignments]) => {
        const [head] = assignments;
        // Map.groupBy never yields an empty group; the guard narrows the type
        // and the head's `project` relation is shared across the group.
        return head ? [[projectId, { project: head.project, assignments }] as const] : [];
      },
    ),
  );
}

// Name-only for referenced-but-unowned projects (incl. archived); no extra query.
function toReferencedProjects(row: SectionRow, owned: OwnedProjects) {
  const referencedRows = [
    ...row.items.map((i) => ({ projectId: i.projectId, project: i.project })),
    ...row.risks.map((r) => ({ projectId: r.projectId, project: r.project })),
    ...row.decisions.map((d) => ({
      projectId: d.productId,
      project: d.project,
    })),
  ];
  const namesById = new Map<string, string>(
    referencedRows.flatMap(({ projectId, project }) =>
      projectId && project?.name && !owned.has(projectId)
        ? ([[projectId, project.name]] as [string, string][])
        : [],
    ),
  );
  return [...namesById.entries()]
    .map(([projectId, projectName]) => ({ projectId, projectName }))
    .sort((a, b) => a.projectName.localeCompare(b.projectName, "ru"));
}

function toOwnedStages(group: AuthorProjectGroup, ctx: ProjectViewContext) {
  return group.assignments
    .map((sa) => ({
      stageId: sa.stageId,
      stageName: sa.stage.name,
      sortOrder: sa.stage.sortOrder,
      status: ctx.stageStatusByKey.get(`${group.project.id}::${sa.stageId}`) ?? null,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

// Cross-lead stageSet is display-only; vacant stages stay excluded.
function toStageSet(project: StageAssignmentRow["project"]) {
  const byStageId = new Map(
    project.stageAssignments.map(
      (sa) =>
        [
          sa.stageId,
          {
            stageId: sa.stageId,
            stageName: sa.stage.name,
            sortOrder: sa.stage.sortOrder,
          },
        ] as const,
    ),
  );
  return [...byStageId.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

// An unowned product (detached by an admin, or never attached) is a legal
// admin state: the report still loads and the owner stays null, which the
// cross-group signal treats as "no foreign owner". More than one edge is
// impossible under GroupProduct_productId_key and stays a hard failure.
function resolveOwnerGroupId(project: StageAssignmentRow["project"]): string | null {
  const ownerGroupIds = project.groupProducts.map((edge) => edge.groupId);
  if (ownerGroupIds.length > 1) {
    throw new Error(
      `Project ${project.id} must have at most one GroupProduct owner, found ${ownerGroupIds.length}`,
    );
  }
  return ownerGroupIds[0] ?? null;
}

function toProjectView(group: AuthorProjectGroup, ctx: ProjectViewContext) {
  const { project } = group;
  const ownedStages = toOwnedStages(group, ctx);
  return {
    projectId: project.id,
    projectName: project.name,
    // The stored product status takes no part: every listed product has own
    // stages, and an earlier blocker must not outlive its risk.
    trafficLight: deriveProductStatus(
      { projectId: project.id, trafficLight: null, ownedStages },
      // The DB column is a plain String (Risk_severity_check CHECK backs
      // the two-value vocabulary); narrow the Prisma-typed string here.
      ctx.sectionRisks.map((r) => ({
        projectId: r.projectId,
        risk: r.risk,
        severity: r.severity as RiskSeverity,
        impact: r.impact,
        mitigation: r.mitigation,
        stageNames: r.stageNames,
      })),
    ).status,
    ownedStages,
    stageSet: toStageSet(project),
    // Freeze the explicit product owner so a published-snapshot read can
    // detect cross-group access without a live project re-query.
    ownerGroupId: resolveOwnerGroupId(project),
  };
}

function toProjectViews(row: SectionRow, owned: OwnedProjects) {
  const ctx: ProjectViewContext = {
    stageStatusByKey: new Map(
      row.stageStatuses.map((ss) => [`${ss.projectId}::${ss.stageId}`, ss.status] as const),
    ),
    sectionRisks: row.risks,
  };
  return [...owned.values()]
    .map((group) => toProjectView(group, ctx))
    .sort((a, b) => a.projectName.localeCompare(b.projectName, "ru"));
}

type ActivityProductLinks = SectionRow["activityStatuses"][number]["activity"]["activityProducts"];

function toLinkedProducts(links: ActivityProductLinks) {
  return links
    .map((link) => ({
      productId: link.product.id,
      productName: link.product.name,
    }))
    .sort(
      (a, b) =>
        a.productName.localeCompare(b.productName, "ru") || a.productId.localeCompare(b.productId),
    );
}

// Keep mid-period archived activity rows listed (history); name-sorted.
function toActivityViews(rows: SectionRow["activityStatuses"], sectionRisks: SectionRisks) {
  return rows
    .map((status) => ({
      activityId: status.activityId,
      activityName: status.activity.name,
      status: asTraffic(status.status),
      note: status.note,
      titleOverride: status.titleOverride,
      jiraAccounts: status.activity.jiraAccounts,
      linkedProducts: toLinkedProducts(status.activity.activityProducts),
      ...deriveActivityStatus(
        asTraffic(status.status),
        sectionRisks
          .filter((risk) => risk.activityId === status.activityId)
          .map((risk) => ({
            severity: risk.severity as RiskSeverity,
            impact: risk.impact,
            mitigation: risk.mitigation,
          })),
      ),
    }))
    .sort(
      (a, b) =>
        a.activityName.localeCompare(b.activityName, "ru") ||
        a.activityId.localeCompare(b.activityId),
    );
}

// Every record that may name a product, with the relation loaded for it.
function toProductReferences(row: SectionRow) {
  return [
    ...row.items.map((item) => ({
      id: item.id,
      parentId: item.projectId,
      project: item.project,
    })),
    ...row.risks.map((risk) => ({
      id: risk.id,
      parentId: risk.projectId,
      project: risk.project,
    })),
    ...row.decisions.map((decision) => ({
      id: decision.id,
      parentId: decision.productId,
      project: decision.project,
    })),
  ];
}

function assertProductRelationsLoaded(row: SectionRow): void {
  const missingRelation = toProductReferences(row).find(
    (
      candidate,
    ): candidate is typeof candidate & {
      parentId: string;
      project: null;
    } => candidate.parentId !== null && candidate.project === null,
  );

  if (missingRelation !== undefined) {
    throw new Error(
      `Report section record ${missingRelation.id} references product ${missingRelation.parentId}, but its product relation was not loaded`,
    );
  }
}

// `derived` feeds everything computed across records — status floors and
// referenced Products; `visible` is the record set this reader may see.
function toSectionFields(derived: SectionRow, visible: SectionRow) {
  const owned = groupAuthorAssignmentsByProject(visible.author.stageAssignments);
  return {
    reportSectionId: visible.id,
    reportId: visible.reportId,
    authorId: visible.authorId,
    authorName: visible.author.name,
    authorRole: visible.author.role,
    version: visible.version,
    status: visible.status,
    submittedAt: visible.submittedAt,
    late: visible.late,
    projects: toProjectViews(derived, owned),
    referencedProjects: toReferencedProjects(visible, owned),
    items: toItemViews(visible.items.toSorted(compareReportRecords), visible.itemOutcomeEvents),
    risks: toRiskViews(visible.risks.toSorted(compareReportRecords)),
    decisions: toDecisionViews(visible.decisions.toSorted(compareReportRecords)),
    activities: toActivityViews(visible.activityStatuses, derived.risks),
    reviews: toReviewViews(visible.sectionReviews, visible),
  };
}

/**
 * Maps a section for every reader except its author: incomplete risks and
 * decisions are removed before floors, referenced Products and record views.
 */
export function mapPrismaToReportSection(row: SectionRow): ReportSectionReadModel {
  assertProductRelationsLoaded(row);
  const complete = toCompleteSectionRow(row);
  return reportSectionReadModelSchema.parse(toSectionFields(complete, complete));
}

/**
 * Maps a section for its own author. Incomplete risks and decisions stay
 * visible with null details and keep their Product named, but only complete
 * risks floor a Product or Activity status. The caller proves authorship.
 */
export function mapPrismaToAuthorReportSection(row: SectionRow): AuthorReportSectionReadModel {
  assertProductRelationsLoaded(row);
  return authorReportSectionReadModelSchema.parse(toSectionFields(toCompleteSectionRow(row), row));
}
