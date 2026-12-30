import { Prisma } from "@prisma/client";
import {
  mapPrismaToReportSection,
  type PrismaReportSectionWithRelations,
  reportSectionFullInclude,
  requirePublishedSnapshot,
} from "@weeklyreport/report-persistence";
import { isCompleteDecision, isCompleteRisk, type MyHistoryResult } from "@weeklyreport/shared";
import { z } from "zod";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { ReportSectionDomainError } from "../../application/lead-form/report-sections.contract.js";
import {
  buildMyHistoryEntries,
  type MyHistorySectionRow,
  productSignals,
  toPublishedHistoryRow,
  toPublishedReportFacts,
} from "../../domain/my-history.js";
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

interface PublishedReportRow {
  readonly id: string;
  readonly archived: boolean;
  readonly publishedSnapshot: Prisma.JsonValue | null;
}

function toPublishedCandidates(report: PublishedReportRow, authorId: string): HistoryCandidate[] {
  const snapshot = requirePublishedSnapshot(report.publishedSnapshot, report.id);
  const scopedSnapshot = requireScopedPublishedSnapshot(
    snapshot,
    { role: "lead", userId: authorId },
    "lead-own",
  );
  const timestamp = scopedSnapshot.publishedAt;
  return scopedSnapshot.sections.map((section): HistoryCandidate => {
    const facts = toPublishedReportFacts(snapshot, report.archived, timestamp);
    return {
      ...toPublishedHistoryRow(section, facts, timestamp),
      // Published rows are ordered by the owning report id in SQL; keep
      // that same coordinate for the merged keyset (section ids differ).
      cursorId: report.id,
      cursorEventAt: timestamp,
      cursorSource: "published",
    };
  });
}

interface HistoryPageRequest {
  readonly cursor: HistoryCursor | undefined;
  readonly limit: number;
}

const liveReportSelect = {
  id: true,
  periodStart: true,
  periodEnd: true,
  deadline: true,
  status: true,
  archived: true,
  periodStatus: true,
  publishedAt: true,
} as const;

type LiveHistoryRow = PrismaReportSectionWithRelations & {
  readonly report: Prisma.ReportGetPayload<{ select: typeof liveReportSelect }>;
};

function queryLiveHistoryRows(
  prisma: Prisma.TransactionClient,
  authorId: string,
  { cursor, limit }: HistoryPageRequest,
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
    include: { ...reportSectionFullInclude, report: { select: liveReportSelect } },
  });
}

function toLiveCandidate(row: LiveHistoryRow): HistoryCandidate {
  return {
    ...row,
    // Unfinished drafts are private: the card counts what the report
    // shows; the entitled author's own count travels as retainedDrafts.
    risks: row.risks.filter(isCompleteRisk),
    decisions: row.decisions
      .filter(isCompleteDecision)
      .map(({ projectId, updatedAt }) => ({ productId: projectId, updatedAt })),
    report: {
      ...row.report,
      reopened: row.report.periodStatus === "reopened",
    },
    ...productSignals(mapPrismaToReportSection(row)),
    cursorId: row.id,
    cursorEventAt: row.createdAt,
    cursorSource: "live",
  };
}

function queryPublishedHistoryReports(
  prisma: Prisma.TransactionClient,
  authorId: string,
  { cursor, limit }: HistoryPageRequest,
) {
  return prisma.report.findMany({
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
}

function compareNewestFirst(left: HistoryCandidate, right: HistoryCandidate): number {
  return (
    right.report.periodStart.getTime() - left.report.periodStart.getTime() ||
    right.cursorEventAt.getTime() - left.cursorEventAt.getTime() ||
    (right.cursorSource === "published" ? 1 : 0) - (left.cursorSource === "published" ? 1 : 0) ||
    right.cursorId.localeCompare(left.cursorId)
  );
}

function encodeCandidateCursor(candidate: HistoryCandidate): string {
  return encodeCursor({
    periodStart: candidate.report.periodStart,
    eventAt: candidate.cursorEventAt,
    source: candidate.cursorSource,
    id: candidate.cursorId,
  });
}

async function readOrganizationTimeZone(prisma: Prisma.TransactionClient): Promise<string> {
  const settings = await prisma.appSettings.findUniqueOrThrow({
    where: { id: "singleton" },
    select: { defaultTimezone: true },
  });
  return settings.defaultTimezone;
}

interface HistoryPagination {
  readonly cursor?: string | undefined;
  readonly limit: number;
}

async function queryMyHistoryPageInTransaction(
  prisma: Prisma.TransactionClient,
  authorId: string,
  pagination: HistoryPagination,
): Promise<MyHistoryResult> {
  const { limit } = pagination;
  const cursor = pagination.cursor ? decodeMyHistoryCursor(pagination.cursor) : undefined;
  // Both source reads must share one database snapshot. Running them in
  // parallel on the root client allows a publish between statements to make
  // the merged page omit or duplicate a report (and invalidate its cursor).
  // Repeatable Read gives the cursor a stable view for the whole merge.
  const liveRows = await queryLiveHistoryRows(prisma, authorId, { cursor, limit });
  const publishedReports = await queryPublishedHistoryReports(prisma, authorId, { cursor, limit });
  const candidates = [
    ...liveRows.map(toLiveCandidate),
    ...publishedReports.flatMap((report) => toPublishedCandidates(report, authorId)),
  ].sort(compareNewestFirst);
  const hasMore = candidates.length > limit;
  const rows = candidates.slice(0, limit);
  const last = rows.at(-1);
  const organizationTimeZone = await readOrganizationTimeZone(prisma);
  return {
    // Read in the same snapshot as the page, after the frozen facts are fixed.
    items: buildMyHistoryEntries(await withRetainedDrafts(prisma, authorId, rows)),
    nextCursor: hasMore && last ? encodeCandidateCursor(last) : null,
    organizationTimeZone,
  };
}

export function queryMyHistoryPage(
  prisma: PrismaService,
  authorId: string,
  pagination: HistoryPagination,
): Promise<MyHistoryResult> {
  return prisma.$transaction((tx) => queryMyHistoryPageInTransaction(tx, authorId, pagination), {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
  });
}
