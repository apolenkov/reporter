import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type {
  ActivityLiveResponse,
  ActivityLiveRow,
  PublishedReportSnapshot,
  UserSession,
} from "@weeklyreport/shared";

import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { groupScopeFilter } from "../../lib/dev-auth-fence/group-scope.js";
import {
  publishedReportScopeWhere,
  requirePublishedSnapshot,
  requireScopedPublishedSnapshot,
} from "../report-sections/index.js";
import type { ActivityRepository } from "./activity.service.js";

interface ActivityReport {
  readonly id: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly periodStatus: ActivityLiveResponse["periodStatus"];
  readonly publishedSnapshot: Prisma.JsonValue | null;
}

interface ActivityLead {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}

interface ActivitySection {
  readonly id: string;
  readonly authorId: string;
  readonly status: ActivityLiveRow["status"];
  readonly submittedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly updatedAt: Date;
  readonly items: readonly {
    readonly updatedAt: Date;
    readonly priorityRank: number | null;
  }[];
  readonly risks: readonly { readonly updatedAt: Date }[];
  readonly decisions: readonly { readonly updatedAt: Date }[];
}

const emptyActivity = (): ActivityLiveResponse => ({
  reportId: null,
  periodStart: null,
  periodEnd: null,
  periodStatus: null,
  rows: [],
});

function buildUnstartedActivityRow(reportId: string, lead: ActivityLead): ActivityLiveRow {
  return {
    reportId,
    reportSectionId: null,
    leadId: lead.id,
    leadName: lead.name,
    email: lead.email,
    status: "draft",
    itemCount: 0,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    lastEditAt: null,
    submittedAt: null,
  };
}

function latestEditAt(section: ActivitySection): Date {
  const timestamps = [
    section.updatedAt,
    ...section.items.map(({ updatedAt }) => updatedAt),
    ...section.risks.map(({ updatedAt }) => updatedAt),
    ...section.decisions.map(({ updatedAt }) => updatedAt),
  ];
  return new Date(Math.max(...timestamps.map((date) => date.getTime())));
}

function buildActivityRow(
  reportId: string,
  lead: ActivityLead,
  section?: ActivitySection,
): ActivityLiveRow {
  if (!section) return buildUnstartedActivityRow(reportId, lead);
  return {
    reportId,
    reportSectionId: section.id,
    leadId: lead.id,
    leadName: lead.name,
    email: lead.email,
    status: section.status,
    itemCount: section.items.length,
    riskCount: section.risks.length,
    decisionCount: section.decisions.length,
    priorityCount: section.items.filter(({ priorityRank }) => priorityRank != null).length,
    lastEditAt: latestEditAt(section),
    submittedAt: section.submittedAt,
    ...(section.revokedAt ? { returned: true } : {}),
  };
}

function buildPublishedActivityRow(
  reportId: string,
  section: PublishedReportSnapshot["sections"][number],
): ActivityLiveRow {
  return {
    reportId,
    reportSectionId: section.reportSectionId,
    leadId: section.authorId,
    leadName: section.authorName,
    // The frozen publication contract intentionally contains no mutable user
    // contact data. Reminder delivery resolves recipients separately.
    email: null,
    status: section.status,
    itemCount: section.items.length,
    riskCount: section.risks.length,
    decisionCount: section.decisions.length,
    priorityCount: section.items.filter(({ priorityRank }) => priorityRank != null).length,
    // Published snapshots preserve content and submission time, not mutable
    // row update timestamps. Do not invent a last-edit time.
    lastEditAt: null,
    submittedAt: section.submittedAt,
  };
}

const sortActivityRows = (rows: readonly ActivityLiveRow[]) =>
  [...rows].sort((left, right) => {
    const statusDifference =
      (left.status === "submitted" ? 1 : 0) - (right.status === "submitted" ? 1 : 0);
    return statusDifference || left.leadName.localeCompare(right.leadName, "ru");
  });

async function readPublishedActivity(
  tx: Prisma.TransactionClient,
  report: ActivityReport,
  session: UserSession,
): Promise<ActivityLiveResponse> {
  if (session.role !== "admin") {
    const admitted = await tx.report.findFirst({
      where: {
        id: report.id,
        ...publishedReportScopeWhere(session),
      },
      select: { id: true },
    });
    if (!admitted) return emptyActivity();
  }
  const snapshot = requireScopedPublishedSnapshot(
    requirePublishedSnapshot(report.publishedSnapshot, report.id),
    session,
  );
  return {
    reportId: report.id,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    periodStatus: report.periodStatus,
    rows: sortActivityRows(
      snapshot.sections.map((section) => buildPublishedActivityRow(report.id, section)),
    ),
  };
}

function findActivityLeads(
  tx: Prisma.TransactionClient,
  session: UserSession,
): Promise<ActivityLead[]> {
  return tx.user.findMany({
    where: { role: "lead", ...groupScopeFilter(session, "user") },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
}

// Single join of sections+children avoids N round-trips for counts and last-edit.
function findActivitySections(
  tx: Prisma.TransactionClient,
  reportId: string,
  session: UserSession,
): Promise<ActivitySection[]> {
  return tx.reportSection.findMany({
    where: {
      reportId,
      ...groupScopeFilter(session, "reportSection"),
    },
    include: {
      items: { select: { updatedAt: true, priorityRank: true } },
      // Unfinished risks and decisions are the author's private
      // drafts (openspec: lead-incomplete-record-drafts): the
      // board counts finished records only.
      risks: {
        where: { impact: { not: null }, mitigation: { not: null } },
        select: { updatedAt: true },
      },
      decisions: {
        where: { impact: { not: null } },
        select: { updatedAt: true },
      },
    },
  });
}

async function readDraftActivity(
  tx: Prisma.TransactionClient,
  report: ActivityReport,
  session: UserSession,
): Promise<ActivityLiveResponse> {
  const [leads, sections] = await Promise.all([
    findActivityLeads(tx, session),
    findActivitySections(tx, report.id, session),
  ]);

  const sectionByAuthor = new Map(sections.map((s) => [s.authorId, s] as const));

  const rows = sortActivityRows(
    leads.map((lead) => buildActivityRow(report.id, lead, sectionByAuthor.get(lead.id))),
  );

  return {
    reportId: report.id,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    periodStatus: report.periodStatus,
    rows,
  };
}

async function readActivity(
  tx: Prisma.TransactionClient,
  reportId: string,
  session: UserSession,
): Promise<ActivityLiveResponse> {
  const report: ActivityReport | null = await tx.report.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      periodStart: true,
      periodEnd: true,
      periodStatus: true,
      publishedSnapshot: true,
    },
  });

  if (!report) return emptyActivity();

  if (report.periodStatus === "published") {
    return readPublishedActivity(tx, report, session);
  }

  return readDraftActivity(tx, report, session);
}

@Injectable()
export class ActivityPrismaRepository implements ActivityRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  readonly getLiveActivity = async (
    reportId: string | null,
    session: UserSession,
  ): Promise<ActivityLiveResponse> => {
    if (!reportId) return emptyActivity();
    return this.prisma.$transaction((tx) => readActivity(tx, reportId, session), {
      isolationLevel: "RepeatableRead",
    });
  };
}
