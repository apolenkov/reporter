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

function loadedProjectName(projectId: string, project: { name: string } | null) {
  if (!project) {
    throw new Error(
      `Record references product ${projectId}, but its project relation was not loaded`,
    );
  }
  return project.name;
}

// Name-only for referenced-but-unowned projects (incl. archived); no extra query.
function toReferencedProjects(row: SectionRow, owned: OwnedProjects) {
  const ids = new Set([...owned.keys(), ...row.projectStatuses.map((s) => s.projectId)]);
  const names = new Map<string, string>();
  for (const { projectId, project } of [...row.items, ...row.risks, ...row.decisions]) {
    const name = loadedProjectName(projectId, project);
    if (!ids.has(projectId)) names.set(projectId, name);
  }
  return [...names].map(([projectId, projectName]) => ({ projectId, projectName })).sort(byName);
}

function byName(
  a: { projectName: string; projectId: string },
  b: { projectName: string; projectId: string },
) {
  return a.projectName.localeCompare(b.projectName, "ru") || a.projectId.localeCompare(b.projectId);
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
    ownerGroupId: project.groupId,
  };
}

function toProjectViews(row: SectionRow, owned: OwnedProjects) {
  const ctx: ProjectViewContext = {
    stageStatusByKey: new Map(
      row.stageStatuses.map((ss) => [`${ss.projectId}::${ss.stageId}`, ss.status] as const),
    ),
    sectionRisks: row.risks,
  };
  const staged = [...owned.values()].map((group) => toProjectView(group, ctx));
  const unstaged = row.projectStatuses
    .filter((mark) => !owned.has(mark.projectId))
    .map((status) => toUnstagedProject(status, ctx.sectionRisks));
  return [...staged, ...unstaged].sort(byName);
}

type ProjectMark = SectionRow["projectStatuses"][number];

function toLinkedProducts(links: ProjectMark["project"]["outgoingLinks"]) {
  return links
    .map(({ target }) => ({ productId: target.id, productName: target.name }))
    .sort(
      (a, b) =>
        a.productName.localeCompare(b.productName, "ru") || a.productId.localeCompare(b.productId),
    );
}

function toUnstagedProject(mark: ProjectMark, risks: SectionRisks) {
  const { project, projectId, status, titleOverride, note } = mark;
  const reportedStatus = asTraffic(status);
  const ownRisks = risks
    .filter((r) => r.projectId === projectId)
    .map(({ severity, impact, mitigation }) => ({
      severity: severity as RiskSeverity,
      impact,
      mitigation,
    }));
  const { derivedStatus, alarmFloor } = deriveActivityStatus(reportedStatus, ownRisks);
  return {
    projectId,
    projectName: project.name,
    ownerGroupId: project.groupId,
    titleOverride,
    note,
    trafficLight: derivedStatus,
    reportedStatus,
    alarmFloor,
    ownedStages: [],
    stageSet: [],
    jiraAccounts: project.jiraAccounts,
    linkedProducts: toLinkedProducts(project.outgoingLinks),
  };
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
    reviews: toReviewViews(visible.sectionReviews, visible),
  };
}

/**
 * Maps a section for every reader except its author: incomplete risks and
 * decisions are removed before floors, referenced Products and record views.
 */
export function mapPrismaToReportSection(row: SectionRow): ReportSectionReadModel {
  const complete = toCompleteSectionRow(row);
  return reportSectionReadModelSchema.parse(toSectionFields(complete, complete));
}

/**
 * Maps a section for its own author. Incomplete risks and decisions stay
 * visible with null details and keep their Product named, but only complete
 * risks floor a Product or Activity status. The caller proves authorship.
 */
export function mapPrismaToAuthorReportSection(row: SectionRow): AuthorReportSectionReadModel {
  return authorReportSectionReadModelSchema.parse(toSectionFields(toCompleteSectionRow(row), row));
}
