import type { Prisma } from "@prisma/client";
import {
  type AnalyticsPeriod,
  type PublishedReportSnapshot,
  type RecordOmission,
  summarizeRecordOmissions,
  type UserSession,
} from "@weeklyreport/shared";

import {
  filterPublishedSnapshotForSession,
  PublishedSnapshotIntegrityError,
  requirePublishedSnapshot,
} from "../../report-sections/index.js";
import {
  collectComparisonCells,
  type ComparisonCell,
  type FrozenProjectName,
  groupReportsByLabel,
  isoDateOnly,
  reportInEffectForPeriod,
} from "../analytics-period-math.js";

interface PublishedAnalyticsRow {
  readonly id: string;
  readonly periodEnd: Date;
  readonly createdAt: Date;
  readonly publishedSnapshot: Prisma.JsonValue | null;
}

type SnapshotSection = PublishedReportSnapshot["sections"][number];
type SnapshotProject = SnapshotSection["projects"][number];

interface AnalyticsSection {
  readonly authorId: string;
  readonly author: { name: string };
  readonly status: SnapshotSection["status"];
  readonly late: SnapshotSection["late"];
  readonly recordOmission: SnapshotSection["recordOmission"];
  readonly projectStatuses: {
    projectId: string;
    status: SnapshotProject["trafficLight"];
    project: FrozenProjectName;
  }[];
  readonly risks: { projectId: string | null; stableId: string; text: string }[];
}

export interface AnalyticsReport {
  readonly id: string;
  readonly periodStart: PublishedReportSnapshot["periodStart"];
  readonly periodEnd: PublishedReportSnapshot["periodEnd"];
  readonly createdAt: Date;
  readonly publishedAt: PublishedReportSnapshot["publishedAt"];
  readonly sections: AnalyticsSection[];
}

function mapAnalyticsSection(section: SnapshotSection): AnalyticsSection {
  return {
    authorId: section.authorId,
    author: { name: section.authorName },
    status: section.status,
    late: section.late,
    recordOmission: section.recordOmission,
    projectStatuses: section.projects.map((project) => ({
      projectId: project.projectId,
      status: project.trafficLight,
      project: { name: project.projectName, catalogName: project.catalogName },
    })),
    // Identity and text are compared here and never leave the server.
    risks: section.risks.map((risk) => ({
      projectId: risk.projectId ?? null,
      stableId: risk.stableId,
      text: risk.risk,
    })),
  };
}

function mapPublishedAnalyticsReport(
  row: PublishedAnalyticsRow,
  session: UserSession,
): AnalyticsReport {
  const snapshot = filterPublishedSnapshotForSession(
    requirePublishedSnapshot(row.publishedSnapshot, row.id),
    session,
  );
  const sections = snapshot.sections.map(mapAnalyticsSection);
  if (sections.length === 0 && session.role !== "admin") {
    throw new PublishedSnapshotIntegrityError(
      `Published snapshot scope projection mismatch for report ${row.id}.`,
    );
  }

  return {
    id: row.id,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    createdAt: row.createdAt,
    publishedAt: snapshot.publishedAt,
    sections,
  };
}

interface AnalyticsPeriodSource {
  readonly id: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly sections: readonly {
    readonly recordOmission?: RecordOmission | undefined;
  }[];
}

// Omissions follow the facts: the same winning snapshot, the sections the
// caller may read and, when asked, the same Product.
export function analyticsPeriod(
  report: AnalyticsPeriodSource,
  projectId?: string,
): AnalyticsPeriod {
  return {
    periodStart: isoDateOnly(report.periodStart),
    periodEnd: isoDateOnly(report.periodEnd),
    reportId: report.id,
    omissions: summarizeRecordOmissions(
      report.sections.map((section) => section.recordOmission),
      projectId === undefined ? undefined : { parentKind: "product", parentId: projectId },
    ),
  };
}

// One report per period label: the publication in effect for it.
export function reportsInEffect(
  rows: readonly PublishedAnalyticsRow[],
  session: UserSession,
): AnalyticsReport[] {
  const reportsByLabel = groupReportsByLabel(
    rows.map((row) => mapPublishedAnalyticsReport(row, session)),
  );
  return [...reportsByLabel.values()].flatMap((group) => {
    const report = reportInEffectForPeriod(group);
    return report === undefined ? [] : [report];
  });
}

interface ComparisonSide {
  readonly period: AnalyticsPeriod | null;
  readonly cells: ReadonlyMap<string, ComparisonCell>;
}

export function mapComparisonSide(
  rows: readonly PublishedAnalyticsRow[],
  session: UserSession,
): ComparisonSide {
  const reports = rows.map((row) => mapPublishedAnalyticsReport(row, session));
  if (groupReportsByLabel(reports).size > 1) {
    throw new PublishedSnapshotIntegrityError(
      "Comparison side contains multiple frozen period end days.",
    );
  }
  const winner = reportInEffectForPeriod(reports);
  return {
    period: winner === undefined ? null : analyticsPeriod(winner),
    cells: collectComparisonCells(reports),
  };
}
