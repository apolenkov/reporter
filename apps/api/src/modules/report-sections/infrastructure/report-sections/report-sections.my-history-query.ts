import { Prisma } from "@prisma/client";
import {
  mapPrismaToReportSection,
  reportSectionFullInclude,
  requirePublishedSnapshot,
} from "@weeklyreport/report-persistence";
import {
  isCompleteDecision,
  isCompleteRisk,
  type MyHistoryResult,
  productStatusIn,
  type PublishedReportSectionReadModel,
  type ReportSectionReadModel,
  summarizeRecordOmissions,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { ReportSectionDomainError } from "../../application/lead-form/report-sections.contract.js";
import { buildMyHistoryEntries, type MyHistorySectionRow } from "../../domain/my-history.js";
import { withRetainedDrafts } from "../lead-form/my-history-retained.query.js";
import { requireScopedPublishedSnapshot } from "../published-lineage-interleaving/published-report-scope.js";

const cursorIdSchema = z.uuid();

interface HistoryCursor {
  periodStart: Date;
  eventAt: Date;
  source: "live" | "published";
  id: string;
}
type HistoryCandidate = MyHistorySectionRow & {
  readonly cursorSource: "live" | "published";
  readonly cursorId: string;
  // Creation of a live section, publication of a published week.
  readonly cursorEventAt: Date;
};

function encodeCursor(value: HistoryCursor): string {
  return Buffer.from(
    JSON.stringify({
      periodStart: value.periodStart.toISOString(),
      eventAt: value.eventAt.toISOString(),
      source: value.source,
      id: value.id,
    }),
    "utf8",
  ).toString("base64url");
}

export function decodeMyHistoryCursor(cursor: string): HistoryCursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("periodStart" in parsed) ||
      !("eventAt" in parsed) ||
      !("source" in parsed) ||
      !("id" in parsed) ||
      typeof parsed.periodStart !== "string" ||
      typeof parsed.eventAt !== "string" ||
      !(parsed.source === "live" || parsed.source === "published") ||
      typeof parsed.id !== "string" ||
      !cursorIdSchema.safeParse(parsed.id).success
    )
      throw new Error("invalid cursor");
    const periodStart = new Date(parsed.periodStart);
    const eventAt = new Date(parsed.eventAt);
    if (Number.isNaN(periodStart.getTime()) || Number.isNaN(eventAt.getTime()))
      throw new TypeError("invalid cursor");
    const source = parsed.source === "published" ? "published" : "live";
    return { periodStart, eventAt, source, id: parsed.id };
  } catch {
    throw new ReportSectionDomainError("INVALID_HISTORY_CURSOR", "Invalid my-history cursor.");
  }
}

function keysetWhere(cursor: HistoryCursor | undefined): Prisma.ReportSectionWhereInput {
  if (!cursor) return {};
  const samePeriod = { report: { periodStart: cursor.periodStart } };
  return {
    OR: [
      { report: { periodStart: { lt: cursor.periodStart } } },
      { ...samePeriod, createdAt: { lt: cursor.eventAt } },
      ...(cursor.source === "published"
        ? [{ ...samePeriod, createdAt: cursor.eventAt }]
        : [{ ...samePeriod, createdAt: cursor.eventAt, id: { lt: cursor.id } }]),
    ],
  };
}

function publishedKeysetWhere(cursor: HistoryCursor | undefined): Prisma.ReportWhereInput {
  if (!cursor) return {};
  return {
    OR: [
      { periodStart: { lt: cursor.periodStart } },
      { periodStart: cursor.periodStart, publishedAt: { lt: cursor.eventAt } },
      ...(cursor.source === "live"
        ? []
        : [
            {
              periodStart: cursor.periodStart,
              publishedAt: cursor.eventAt,
              id: { lt: cursor.id },
            },
          ]),
    ],
  };
}

function productSignals(
  section: ReportSectionReadModel,
): Pick<MyHistorySectionRow, "productLights" | "markedWithoutRiskCount"> {
  const products = section.projects.map((project) => ({
    projectId: project.projectId,
    ...productStatusIn(section, project),
  }));
  return {
    productLights: products.map(({ projectId, status }) => ({ projectId, status })),
    markedWithoutRiskCount: products.filter(({ unbackedMark }) => unbackedMark !== null).length,
  };
}

function publishedStageStatusRows(
  project: PublishedReportSectionReadModel["projects"][number],
  timestamp: Date,
) {
  return project.ownedStages.map(() => ({
    projectId: project.projectId,
    updatedAt: timestamp,
  }));
}

function publishedHistoryRows(
  rows: readonly {
    readonly id: string;
    readonly archived: boolean;
    readonly publishedSnapshot: Prisma.JsonValue | null;
  }[],
  authorId: string,
): HistoryCandidate[] {
  return rows.flatMap((report) => {
    const snapshot = requirePublishedSnapshot(report.publishedSnapshot, report.id);
    const scopedSnapshot = requireScopedPublishedSnapshot(
      snapshot,
      { role: "lead", userId: authorId },
      "lead-own",
    );
    const timestamp = scopedSnapshot.publishedAt;
    return scopedSnapshot.sections.map((section) => ({
      id: section.reportSectionId,
      status: section.status,
      submittedAt: section.submittedAt,
      createdAt: null,
      updatedAt: null,
      report: {
        id: snapshot.reportId,
        periodStart: snapshot.periodStart,
        periodEnd: snapshot.periodEnd,
        deadline: snapshot.deadline,
        status: snapshot.status,
        archived: report.archived,
        // This query only reads periods whose periodStatus is `published`.
        reopened: false,
        publishedAt: timestamp,
      },
      items: section.items.map((item) => ({
        projectId: item.projectId ?? null,
        updatedAt: timestamp,
        priorityRank: item.priorityRank ?? null,
      })),
      risks: section.risks.map((risk) => ({
        projectId: risk.projectId ?? null,
        updatedAt: timestamp,
      })),
      decisions: section.decisions.map((decision) => ({
        productId: decision.productId ?? null,
        updatedAt: timestamp,
      })),
      projectStatuses: section.projects.map((project) => ({
        projectId: project.projectId,
        status: project.trafficLight,
        updatedAt: timestamp,
      })),
      ...productSignals(section),
      stageStatuses: section.projects.flatMap((project) =>
        publishedStageStatusRows(project, timestamp),
      ),
      // The author's own section, so the frozen count needs no scope lens.
      publishedOmissions: summarizeRecordOmissions([section.recordOmission]),
      // Published rows are ordered by the owning report id in SQL; keep
      // that same coordinate for the merged keyset (section ids differ).
      cursorId: report.id,
      cursorEventAt: timestamp,
      cursorSource: "published" as const,
    }));
  });
}

function queryLiveHistoryRows(
  prisma: Prisma.TransactionClient,
  authorId: string,
  cursor: Parameters<typeof keysetWhere>[0],
  limit: number,
) {
  return prisma.reportSection.findMany({
    where: {
      authorId,
      report: { periodStatus: { not: "published" } },
      ...keysetWhere(cursor),
    },
    orderBy: [{ report: { periodStart: "desc" } }, { createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    // The full section include lets the report's own mapper derive each
    // product's effective light, so the card cannot drift from the report.
    include: {
      ...reportSectionFullInclude,
      report: {
        select: {
          id: true,
          periodStart: true,
          periodEnd: true,
          deadline: true,
          status: true,
          archived: true,
          periodStatus: true,
          publishedAt: true,
        },
      },
    },
  });
}

async function queryMyHistoryPageInTransaction(
  prisma: Prisma.TransactionClient,
  authorId: string,
  pagination: {
    readonly cursor?: string | undefined;
    readonly limit: number;
  },
): Promise<MyHistoryResult> {
  const { limit } = pagination;
  const cursor = pagination.cursor ? decodeMyHistoryCursor(pagination.cursor) : undefined;
  // Both source reads must share one database snapshot. Running them in
  // parallel on the root client allows a publish between statements to make
  // the merged page omit or duplicate a report (and invalidate its cursor).
  // Repeatable Read gives the cursor a stable view for the whole merge.
  const liveRows = await queryLiveHistoryRows(prisma, authorId, cursor, limit);
  const publishedReports = await prisma.report.findMany({
    where: {
      status: "published",
      periodStatus: "published",
      publishedSectionScopes: { some: { authorId } },
      publishedSnapshot: { not: Prisma.JsonNull },
      ...publishedKeysetWhere(cursor),
    },
    orderBy: [{ periodStart: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: { id: true, archived: true, publishedSnapshot: true },
  });
  const candidates: HistoryCandidate[] = [
    ...liveRows.map((row) => ({
      ...row,
      // Unfinished drafts are private: the card counts what the report
      // shows; the entitled author's own count travels as retainedDrafts.
      risks: row.risks.filter(isCompleteRisk),
      decisions: row.decisions.filter(isCompleteDecision),
      report: {
        ...row.report,
        reopened: row.report.periodStatus === "reopened",
      },
      ...productSignals(mapPrismaToReportSection(row)),
      cursorId: row.id,
      cursorEventAt: row.createdAt,
      cursorSource: "live" as const,
    })),
    ...publishedHistoryRows(publishedReports, authorId),
  ].sort(
    (left, right) =>
      right.report.periodStart.getTime() - left.report.periodStart.getTime() ||
      right.cursorEventAt.getTime() - left.cursorEventAt.getTime() ||
      (right.cursorSource === "published" ? 1 : 0) - (left.cursorSource === "published" ? 1 : 0) ||
      right.cursorId.localeCompare(left.cursorId),
  );
  const hasMore = candidates.length > limit;
  const rows = candidates.slice(0, limit);
  const last = rows.at(-1);
  const settings = await prisma.appSettings.findUniqueOrThrow({
    where: { id: "singleton" },
    select: { defaultTimezone: true },
  });
  return {
    // Read in the same snapshot as the page, after the frozen facts are fixed.
    items: buildMyHistoryEntries(await withRetainedDrafts(prisma, authorId, rows)),
    nextCursor:
      hasMore && last
        ? encodeCursor({
            periodStart: last.report.periodStart,
            eventAt: last.cursorEventAt,
            source: last.cursorSource,
            id: last.cursorId,
          })
        : null,
    organizationTimeZone: settings.defaultTimezone,
  };
}

export function queryMyHistoryPage(
  prisma: PrismaService,
  authorId: string,
  pagination: {
    readonly cursor?: string | undefined;
    readonly limit: number;
  },
): Promise<MyHistoryResult> {
  return prisma.$transaction((tx) => queryMyHistoryPageInTransaction(tx, authorId, pagination), {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
  });
}
