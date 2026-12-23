import type { Prisma } from "@prisma/client";
import { publishedSnapshotFailure } from "@weeklyreport/report-persistence";
import {
  type LeadOpenWorkHistoryOccurrence,
  leadOpenWorkHistoryOccurrenceSchema,
  type LeadOpenWorkHistoryOutput,
  leadOpenWorkHistoryOutputSchema,
  type LeadStatusOverviewPredecessor,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { LeadFormConstraintError } from "../../domain/lead-form-shared.js";
import {
  resolveStatusOverviewPredecessor,
  type StatusOverviewPredecessorRow,
} from "./lead-form-status-overview.predecessor.js";

const cursorIdSchema = z.uuid();

interface OpenWorkCursor {
  readonly periodStart: Date;
  readonly createdAt: Date;
  readonly id: string;
}

interface OpenWorkPageRequest {
  readonly authorId: string;
  readonly pagination: { readonly cursor?: string | undefined; readonly limit: number };
}

interface OpenWorkReportRow extends StatusOverviewPredecessorRow {
  readonly createdAt: Date;
  readonly status: "draft" | "published";
  readonly periodStatus: "open" | "published" | "reopened";
}

function encodeOpenWorkCursor(value: OpenWorkCursor): string {
  return Buffer.from(
    JSON.stringify({
      periodStart: value.periodStart.toISOString(),
      createdAt: value.createdAt.toISOString(),
      id: value.id,
    }),
    "utf8",
  ).toString("base64url");
}

function parseCursorDate(value: unknown): Date {
  if (typeof value !== "string") throw new TypeError("invalid cursor date");
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new Error("invalid cursor date");
  }
  return parsed;
}

/** Decodes a private report keyset without accepting partial coordinates. */
export function decodeOpenWorkCursor(cursor: string): OpenWorkCursor {
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      value === null ||
      typeof value !== "object" ||
      !("periodStart" in value) ||
      !("createdAt" in value) ||
      !("id" in value) ||
      typeof value.id !== "string" ||
      !cursorIdSchema.safeParse(value.id).success
    ) {
      throw new Error("invalid cursor shape");
    }
    return {
      periodStart: parseCursorDate(value.periodStart),
      createdAt: parseCursorDate(value.createdAt),
      id: value.id,
    };
  } catch {
    throw new LeadFormConstraintError("Invalid open-work cursor.");
  }
}

function keysetWhere(cursor: OpenWorkCursor | undefined): Prisma.ReportWhereInput {
  if (!cursor) return {};
  return {
    OR: [
      { periodStart: { lt: cursor.periodStart } },
      {
        periodStart: cursor.periodStart,
        createdAt: { lt: cursor.createdAt },
      },
      {
        periodStart: cursor.periodStart,
        createdAt: cursor.createdAt,
        id: { lt: cursor.id },
      },
    ],
  };
}

function historicalParent(
  section: ReportSectionReadModel,
  item: ReportSectionReadModel["items"][number],
): LeadOpenWorkHistoryOccurrence["parent"] {
  if (item.projectId) {
    const name =
      section.projects.find((project) => project.projectId === item.projectId)?.projectName ??
      section.referencedProjects.find((project) => project.projectId === item.projectId)
        ?.projectName ??
      null;
    return { kind: "product", id: item.projectId, name };
  }
  if (item.activityId) {
    const name =
      section.activities.find((activity) => activity.activityId === item.activityId)
        ?.activityName ?? null;
    return { kind: "activity", id: item.activityId, name };
  }
  throw publishedSnapshotFailure(
    section.reportId,
    "Historical section item has no validated parent.",
  );
}

// A published report without a snapshot is corrupt only for an author it indexed.
function assertAuthorNotIndexed(report: OpenWorkReportRow, authorId: string): void {
  if (report.publishedSectionScopes.some((scope) => scope.authorId === authorId)) {
    throw publishedSnapshotFailure(report.id, "snapshot is absent.");
  }
}

function assertPredecessorIsValid(reportId: string, source: LeadStatusOverviewPredecessor): void {
  if (source.availability === "unavailable" && source.reason === "invalid_published_snapshot") {
    throw publishedSnapshotFailure(reportId, "snapshot is invalid.");
  }
}

function assertPublishedSectionIsIndexed(
  report: OpenWorkReportRow,
  authorId: string,
  source: LeadStatusOverviewPredecessor,
): void {
  if (
    source.availability === "available" &&
    source.source === "published" &&
    !report.publishedSectionScopes.some(
      (scope) =>
        scope.authorId === authorId && scope.reportSectionId === source.section.reportSectionId,
    )
  ) {
    throw publishedSnapshotFailure(report.id, "indexed section scope does not match the snapshot.");
  }
}

function submittedOccurrences(
  source: LeadStatusOverviewPredecessor,
): LeadOpenWorkHistoryOccurrence[] {
  if (source.availability === "unavailable" || source.section.status !== "submitted") {
    return [];
  }

  return source.section.items.map((item) =>
    leadOpenWorkHistoryOccurrenceSchema.parse({
      source: source.source,
      reportId: source.reportId,
      reportSectionId: source.section.reportSectionId,
      periodStart: source.periodStart,
      periodEnd: source.periodEnd,
      parent: historicalParent(source.section, item),
      item,
    }),
  );
}

async function occurrencesForReport(
  tx: Prisma.TransactionClient,
  report: OpenWorkReportRow,
  authorId: string,
): Promise<LeadOpenWorkHistoryOccurrence[]> {
  if (
    report.publishedSnapshot === null &&
    (report.status === "published" || report.periodStatus === "published")
  ) {
    assertAuthorNotIndexed(report, authorId);
    return [];
  }

  const source = await resolveStatusOverviewPredecessor(tx, report, {
    authorId,
    viewerId: authorId,
    role: "lead",
  });
  assertPredecessorIsValid(report.id, source);
  assertPublishedSectionIsIndexed(report, authorId, source);
  return submittedOccurrences(source);
}

async function occurrencesForReports(
  tx: Prisma.TransactionClient,
  reports: readonly OpenWorkReportRow[],
  authorId: string,
): Promise<LeadOpenWorkHistoryOccurrence[]> {
  const occurrences: LeadOpenWorkHistoryOccurrence[] = [];
  for (const report of reports) {
    occurrences.push(...(await occurrencesForReport(tx, report, authorId)));
  }
  return occurrences;
}

function openWorkReportSelect(authorId: string) {
  return {
    id: true,
    periodStart: true,
    periodEnd: true,
    createdAt: true,
    status: true,
    periodStatus: true,
    publishedSnapshot: true,
    publishedSectionScopes: {
      where: { authorId },
      select: {
        authorId: true,
        reportSectionId: true,
        groupId: true,
      },
    },
  } as const satisfies Prisma.ReportSelect;
}

function findOlderReports(
  tx: Prisma.TransactionClient,
  periodStart: Date,
  { authorId, pagination }: OpenWorkPageRequest,
) {
  const cursor = pagination.cursor ? decodeOpenWorkCursor(pagination.cursor) : undefined;
  return tx.report.findMany({
    where: {
      periodStart: { lt: periodStart },
      ...keysetWhere(cursor),
    },
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: pagination.limit + 1,
    select: openWorkReportSelect(authorId),
  });
}

// The query reads one row past the page to learn whether another page exists.
function nextOpenWorkCursor(candidates: readonly OpenWorkCursor[], limit: number): string | null {
  const last = candidates.slice(0, limit).at(-1);
  return candidates.length > limit && last ? encodeOpenWorkCursor(last) : null;
}

async function queryOpenWorkPageInTransaction(
  tx: Prisma.TransactionClient,
  reportId: string,
  request: OpenWorkPageRequest,
): Promise<LeadOpenWorkHistoryOutput | null> {
  const target = await tx.report.findUnique({
    where: { id: reportId },
    select: { periodStart: true },
  });
  if (!target) return null;

  const { authorId, pagination } = request;
  const candidates = await findOlderReports(tx, target.periodStart, request);
  const reports = candidates.slice(0, pagination.limit);
  const occurrences = await occurrencesForReports(tx, reports, authorId);
  return leadOpenWorkHistoryOutputSchema.parse({
    occurrences,
    nextCursor: nextOpenWorkCursor(candidates, pagination.limit),
  });
}

/** Reads one bounded page of older reports on a single repeatable snapshot. */
export function queryLeadOpenWorkPage(
  prisma: PrismaService,
  reportId: string,
  request: OpenWorkPageRequest,
): Promise<LeadOpenWorkHistoryOutput | null> {
  return prisma.$transaction((tx) => queryOpenWorkPageInTransaction(tx, reportId, request), {
    isolationLevel: "RepeatableRead",
  });
}
