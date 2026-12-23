import type { Prisma } from "@prisma/client";
import {
  COMPILED_HISTORY_LIMIT,
  countCompletedWeekStreak,
  type PeriodStatus,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import {
  publishedReportScopeWhere,
  requirePublishedSnapshot,
  requireScopedPublishedSnapshot,
} from "../report-sections/index.js";
import type { CompiledHistoryReportRow } from "./compiled-history.js";
import type { WeeklyReportScopeSession } from "./weekly-report/weekly-report.service.js";

// Viewer-only: reopened periods (status published, periodStatus reopened)
// would appear as broken History links; head/lead must still see them.
function viewerPeriodWhere(session: WeeklyReportScopeSession): Prisma.ReportWhereInput {
  return session.role === "viewer" ? { periodStatus: "published" as const } : {};
}

function historyListWhere(
  session: WeeklyReportScopeSession,
  includeArchive: boolean,
): Prisma.ReportWhereInput {
  return {
    status: "published" as const,
    ...(includeArchive ? {} : { archived: false }),
    ...viewerPeriodWhere(session),
    ...publishedReportScopeWhere(session, "lead-own"),
  };
}

function historyArchiveCountWhere(session: WeeklyReportScopeSession): Prisma.ReportWhereInput {
  return {
    status: "published" as const,
    archived: true,
    ...viewerPeriodWhere(session),
    ...publishedReportScopeWhere(session, "lead-own"),
  };
}

function toScopedHistoryRow(
  report: {
    readonly id: string;
    readonly archived: boolean;
    readonly periodStatus: PeriodStatus;
    readonly publishedSnapshot: Prisma.JsonValue | null;
  },
  session: WeeklyReportScopeSession,
): CompiledHistoryReportRow {
  const snapshot = requirePublishedSnapshot(report.publishedSnapshot, report.id);
  const scopedSnapshot = requireScopedPublishedSnapshot(snapshot, session, "lead-own");
  return {
    archived: report.archived,
    reopened: report.periodStatus === "reopened",
    snapshot: scopedSnapshot,
  };
}

export async function queryCompiledHistory(
  prisma: PrismaService,
  session: WeeklyReportScopeSession,
  includeArchive: boolean,
  reportId?: string,
): Promise<{
  reports: readonly CompiledHistoryReportRow[];
  archiveCount: number;
  completedStreak: number;
  truncated: boolean;
  organizationTimeZone: string;
}> {
  const listed = historyListWhere(session, includeArchive);
  const [reportCandidates, archiveCount, streakPeriods, settings] = await Promise.all([
    prisma.report.findMany({
      // One asked report keeps the reader's scope.
      where: reportId === undefined ? listed : { AND: [listed, { id: reportId }] },
      orderBy: [{ periodStart: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
      take: COMPILED_HISTORY_LIMIT + 1,
      select: {
        id: true,
        archived: true,
        periodStatus: true,
        publishedSnapshot: true,
      },
    }),
    prisma.report.count({
      where: historyArchiveCountWhere(session),
    }),
    // Archived weeks count too, so the streak does not change with the filter.
    prisma.report.findMany({
      where: historyListWhere(session, true),
      orderBy: [{ periodStart: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
      take: COMPILED_HISTORY_LIMIT,
      select: { periodStart: true, periodEnd: true, periodStatus: true },
    }),
    prisma.appSettings.findUniqueOrThrow({
      where: { id: "singleton" },
      select: { defaultTimezone: true },
    }),
  ]);

  const reports = reportCandidates
    .slice(0, COMPILED_HISTORY_LIMIT)
    .map((report) => toScopedHistoryRow(report, session));

  return {
    reports,
    archiveCount,
    completedStreak: countCompletedWeekStreak(
      streakPeriods.map(({ periodStart, periodEnd, periodStatus }) => ({
        periodStart,
        periodEnd,
        completed: periodStatus === "published",
      })),
    ),
    truncated: reportCandidates.length > COMPILED_HISTORY_LIMIT,
    organizationTimeZone: settings.defaultTimezone,
  };
}
