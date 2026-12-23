import { Inject, Injectable } from "@nestjs/common";
import {
  type LeadVelocityInput,
  type LeadVelocityOutput,
  type PeriodComparisonInput,
  type PeriodComparisonOutput,
  type TrafficLightHistoryInput,
  type TrafficLightHistoryOutput,
  type UserSession,
} from "@weeklyreport/shared";

import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { guardGroupScope } from "../../lib/dev-auth-fence/group-scope.js";
import { publishedReportScopeWhere } from "../report-sections/index.js";
import type { AnalyticsRepository } from "./analytics/analytics.service.js";
import {
  comparisonRows,
  onlyLeadSections,
  periodLeads,
  trafficLightGrid,
} from "./analytics/period-views.js";
import { mapComparisonSide, reportsInEffect } from "./analytics/published-report.js";
import { nextUtcDay, startOfUtcDay } from "./analytics-period-math.js";

// Both lifecycle fields must confirm that editing is closed. Reopened reports
// retain their last snapshot for read-only history, but settled analytics must
// not surface it until the next publication.
const PUBLISHED_FLOOR = {
  status: "published" as const,
  periodStatus: "published" as const,
  archived: false,
};

const publishedAnalyticsSelect = {
  id: true,
  periodEnd: true,
  createdAt: true,
  publishedSnapshot: true,
} as const;

@Injectable()
export class AnalyticsPrismaRepository implements AnalyticsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  readonly trafficLightHistory = async (
    input: TrafficLightHistoryInput,
    session: UserSession,
  ): Promise<TrafficLightHistoryOutput> => {
    guardGroupScope(session);
    const reportRows = await this.findReportsInRange(input, session);
    const reports = onlyLeadSections(reportsInEffect(reportRows, session), input.leadId);
    return trafficLightGrid(reports, input.projectId);
  };

  readonly leadVelocity = async (
    input: LeadVelocityInput,
    session: UserSession,
  ): Promise<LeadVelocityOutput> => {
    guardGroupScope(session);
    const reportRows = await this.findReportsInRange(input, session);
    return reportsInEffect(reportRows, session).map(periodLeads);
  };

  readonly periodComparison = async (
    input: PeriodComparisonInput,
    session: UserSession,
  ): Promise<PeriodComparisonOutput> => {
    guardGroupScope(session);
    const [a, b] = await Promise.all([
      this.findReportsEndingOn(input.periodA, session),
      this.findReportsEndingOn(input.periodB, session),
    ]);

    const sideA = mapComparisonSide(a, session);
    const sideB = mapComparisonSide(b, session);

    return {
      periodA: sideA.period,
      periodB: sideB.period,
      rows: comparisonRows(sideA.cells, sideB.cells),
    };
  };

  private readonly findReportsInRange = (
    input: Readonly<{ periodFrom: string; periodTo: string }>,
    session: UserSession,
  ) =>
    this.prisma.report.findMany({
      where: {
        ...PUBLISHED_FLOOR,
        ...publishedReportScopeWhere(session),
        periodStart: { gte: new Date(input.periodFrom) },
        // Half-open upper bound so a periodEnd later in the periodTo day is
        // still included (a bare `lte: midnight(periodTo)` drops it).
        periodEnd: { lt: nextUtcDay(input.periodTo) },
      },
      select: publishedAnalyticsSelect,
      orderBy: { periodEnd: "asc" },
    });

  private readonly findReportsEndingOn = (date: string, session: UserSession) =>
    this.prisma.report.findMany({
      where: {
        ...PUBLISHED_FLOOR,
        ...publishedReportScopeWhere(session),
        // Day-range match: a date-only label must match a full-timestamp
        // periodEnd regardless of its time component.
        periodEnd: { gte: startOfUtcDay(date), lt: nextUtcDay(date) },
      },
      select: publishedAnalyticsSelect,
    });
}
