import type { Prisma } from "@prisma/client";
import {
  computeReminderFireAt,
  computeReportProgress,
  isCompleteDecision,
  isCompleteRisk,
  type RecordOmissionSummary,
  reminderPolicyAppliesTo,
  type ReportSectionReadModel,
  type UserSession,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { editableReminderReportWhere } from "../reminders/index.js";
import { mapPrismaToReportSection } from "../report-sections/index.js";
import { isDesignatedReviewer } from "../review/index.js";
import { computeCrossGroupSignal } from "./cross-group-signal.js";
import { countPublicationReadiness } from "./weekly-report/publication-readiness.js";
import type {
  WeeklyReportRepositoryResult,
  WeeklyReportScopeSession,
} from "./weekly-report/weekly-report.service.js";
import {
  buildLiveResult,
  deriveScopeFilters,
  isOrgWideProgressRole,
  requireLiveGroupName,
  type WeeklyReportLiveSection,
  type WeeklyReportProjectRow,
  type WeeklyReportRow,
} from "./weekly-report-read-model/weekly-report-read-model.js";

type WeeklyReportDb = PrismaService | Prisma.TransactionClient;

export async function buildLiveReportResult(
  db: WeeklyReportDb,
  report: WeeklyReportRow,
  session: UserSession,
): Promise<WeeklyReportRepositoryResult> {
  const { userScope, projectScope } = deriveScopeFilters(session);
  const { progressLeads, progressSections, projects, activeDeadlineRuleId } =
    await fetchReportDependencies(db, report, {
      progressScope: isOrgWideProgressRole(session) ? undefined : userScope,
      projectScope,
    });
  const crossGroup = computeCrossGroupSignal(session, projects);
  const leadSections = await buildLiveSections(db, report, session);
  const expectedLeadIds = new Set(progressLeads.map((lead) => lead.id));
  const progress = computeReportProgress(expectedLeadIds, progressSections);

  return buildLiveResult(report, leadSections, {
    projects,
    crossGroup,
    progress,
    activeDeadlineRuleId,
    publication: isOrgWideProgressRole(session)
      ? {
          publicationOmissions: await countPublicationOmissions(db, report.id),
          publicationReadiness: await countPublicationReadiness(db, report.id, expectedLeadIds),
        }
      : undefined,
  });
}

// A publication freezes every group's sections, so the role that publishes is
// told the unfinished records of all of them: two totals, with no text, author
// or group behind them (openspec: lead-incomplete-record-drafts).
async function countPublicationOmissions(
  db: WeeklyReportDb,
  reportId: string,
): Promise<RecordOmissionSummary> {
  const [risks, decisions] = await Promise.all([
    db.risk.findMany({
      where: { reportSection: { reportId } },
      select: { impact: true, mitigation: true },
    }),
    db.decision.findMany({
      where: { reportSection: { reportId } },
      select: { impact: true },
    }),
  ]);
  return {
    risks: risks.filter((risk) => !isCompleteRisk(risk)).length,
    decisions: decisions.filter((decision) => !isCompleteDecision(decision)).length,
    unknown: false,
  };
}

interface ReportDependencyScopes {
  readonly progressScope: Record<string, unknown> | undefined;
  readonly projectScope: Record<string, unknown> | undefined;
}

interface ReportDependencies {
  readonly progressLeads: { id: string }[];
  readonly progressSections: { authorId: string; status: string }[];
  readonly projects: WeeklyReportProjectRow[];
  readonly activeDeadlineRuleId: string | null;
}

type DeadlineRuleCandidate = Prisma.ReminderRuleGetPayload<{
  select: { id: true; fireAt: true; timezone: true; policy: true };
}>;

function findProgressLeads(db: WeeklyReportDb, progressScope: Record<string, unknown> | undefined) {
  return db.user.findMany({
    where: { role: "lead", isActive: true, ...progressScope },
    select: { id: true },
  });
}

function findProgressSections(
  db: WeeklyReportDb,
  reportId: string,
  progressScope: Record<string, unknown> | undefined,
) {
  return db.reportSection.findMany({
    where: {
      reportId,
      ...(progressScope ? { author: progressScope } : {}),
    },
    select: { authorId: true, status: true },
  });
}

function findLiveProjects(db: WeeklyReportDb, projectScope: Record<string, unknown> | undefined) {
  return db.project.findMany({
    where: { archived: false, ...projectScope },
    include: {
      leads: { select: { lead: { select: { reportingGroupId: true } } } },
      stageAssignments: true,
    },
  });
}

function findDeadlineRule(db: WeeklyReportDb, report: WeeklyReportRow) {
  return report.deadline === null
    ? Promise.resolve(null)
    : db.reminderRule.findFirst({
        where: {
          reportId: report.id,
          kind: "deadline",
          status: "active",
          deadline: report.deadline,
          policy: { active: true },
          report: editableReminderReportWhere,
        },
        orderBy: { version: "desc" },
        select: { id: true, fireAt: true, timezone: true, policy: true },
      });
}

// The rule counts only while it still matches its policy and the current deadline.
function toActiveDeadlineRuleId(
  rule: DeadlineRuleCandidate | null,
  deadline: Date | null,
): string | null {
  return rule &&
    deadline &&
    rule.policy.kind === "deadline" &&
    rule.timezone === rule.policy.timezone &&
    reminderPolicyAppliesTo(rule.policy, deadline) &&
    rule.fireAt.getTime() === computeReminderFireAt(deadline, rule.policy.offsetMinutes).getTime()
    ? rule.id
    : null;
}

async function fetchReportDependencies(
  db: WeeklyReportDb,
  report: WeeklyReportRow,
  { progressScope, projectScope }: ReportDependencyScopes,
): Promise<ReportDependencies> {
  const [progressLeads, progressSections, projects, activeDeadlineRule] = await Promise.all([
    findProgressLeads(db, progressScope),
    findProgressSections(db, report.id, progressScope),
    findLiveProjects(db, projectScope),
    findDeadlineRule(db, report),
  ]);

  return {
    progressLeads,
    progressSections,
    projects,
    activeDeadlineRuleId: toActiveDeadlineRuleId(activeDeadlineRule, report.deadline),
  };
}

function distinctGroupIdsOf(sectionGroupIds: ReadonlyMap<string, string | null>): string[] {
  return [
    ...new Set(
      [...sectionGroupIds.values()].filter((groupId): groupId is string => groupId !== null),
    ),
  ];
}

async function buildLiveSections(
  db: WeeklyReportDb,
  report: WeeklyReportRow,
  session: UserSession,
): Promise<WeeklyReportLiveSection[]> {
  const sectionGroupIds = new Map<string, string | null>(
    report.sections.map((section) => [section.id, section.author.reportingGroupId ?? null]),
  );
  const distinctGroupIds = distinctGroupIdsOf(sectionGroupIds);
  const [viewerReviewGroupIds, namesByGroupId] = await Promise.all([
    resolveViewerReviewGroupIds(db, session, distinctGroupIds),
    resolveGroupNames(db, distinctGroupIds),
  ]);
  const mappedSections: ReportSectionReadModel[] = report.sections.map(mapPrismaToReportSection);

  return mappedSections.map((section) => {
    const groupId = sectionGroupIds.get(section.reportSectionId) ?? null;
    return {
      ...section,
      groupId,
      groupName: requireLiveGroupName(groupId, namesByGroupId),
      canReview:
        groupId !== null &&
        isDesignatedReviewer(session, groupId, viewerReviewGroupIds.has(groupId)),
    };
  });
}

async function resolveGroupNames(
  db: WeeklyReportDb,
  distinctGroupIds: readonly string[],
): Promise<Map<string, string>> {
  if (distinctGroupIds.length === 0) return new Map();
  const rows = await db.reportingGroup.findMany({
    where: { id: { in: [...distinctGroupIds] } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((row) => [row.id, row.name] as const));
}

async function resolveViewerReviewGroupIds(
  db: WeeklyReportDb,
  session: WeeklyReportScopeSession,
  distinctGroupIds: readonly string[],
): Promise<Set<string>> {
  if (session.role !== "viewer" || distinctGroupIds.length === 0) {
    return new Set();
  }
  const rows = await db.viewerGroupAccess.findMany({
    where: {
      viewerUserId: session.userId,
      groupId: { in: [...distinctGroupIds] },
      canReview: true,
    },
    select: { groupId: true },
  });
  return new Set(rows.map((row) => row.groupId));
}
