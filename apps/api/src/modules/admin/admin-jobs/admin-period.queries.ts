import type { Prisma } from "@prisma/client";
import { computeReportProgress, type PeriodState, type ReportProgress } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { lockAllReminderPolicies } from "../../reminders/index.js";
import { requirePublishedSnapshot } from "../../report-sections/index.js";
import type {
  PeriodListCursor,
  PeriodRowFromRepo,
} from "../admin-reopen-request-lifecycle/admin-shared";
import {
  AdminAccessError,
  AdminPeriodNotFoundError,
} from "../admin-reopen-request-lifecycle/admin-shared.js";

// Read side of the Admin Periods tab; lifecycle-transition writes
// (create/update/archive/unarchive) live in `admin-period-lifecycle.ts`.

type PeriodSelection = Omit<PeriodRowFromRepo, "submittedCount" | "totalCount">;

async function readProgressRows(prisma: PrismaService, liveIds: string[], publishedIds: string[]) {
  return Promise.all([
    liveIds.length === 0
      ? []
      : prisma.user.findMany({
          where: { role: "lead", isActive: true },
          select: { id: true },
        }),
    prisma.reportSection.findMany({
      where: { reportId: { in: liveIds } },
      select: { reportId: true, authorId: true, status: true },
    }),
    prisma.report.findMany({
      where: { id: { in: publishedIds } },
      select: { id: true, publishedSnapshot: true },
    }),
  ]);
}

function splitPeriodIds(periods: readonly Pick<PeriodSelection, "id" | "periodStatus">[]) {
  const publishedIds = periods
    .filter((period) => period.periodStatus === "published")
    .map((period) => period.id);
  const liveIds = periods
    .filter((period) => period.periodStatus !== "published")
    .map((period) => period.id);
  return { publishedIds, liveIds };
}

// One denominator everywhere (`weekly-progress-denominator`): open periods
// count org-wide active leads, published periods the authors frozen in their
// snapshot. Both sides go through the shared `computeReportProgress`.
async function fetchProgress(
  prisma: PrismaService,
  periods: readonly Pick<PeriodSelection, "id" | "periodStatus">[],
): Promise<ReadonlyMap<string, ReportProgress>> {
  const { publishedIds, liveIds } = splitPeriodIds(periods);
  const [leads, liveSections, publishedRows] = await readProgressRows(
    prisma,
    liveIds,
    publishedIds,
  );

  const progress = new Map<string, ReportProgress>();
  const leadIds = leads.map((lead) => lead.id);
  const sectionsByReport = Map.groupBy(liveSections, (section) => section.reportId);
  for (const reportId of liveIds) {
    progress.set(reportId, computeReportProgress(leadIds, sectionsByReport.get(reportId) ?? []));
  }
  for (const row of publishedRows) {
    const { sections } = requirePublishedSnapshot(row.publishedSnapshot, row.id);
    progress.set(
      row.id,
      computeReportProgress(
        sections.map((section) => section.authorId),
        sections,
      ),
    );
  }
  return progress;
}

interface PeriodListFilter {
  states: readonly PeriodState[];
  cursor?: PeriodListCursor;
  limit: number;
}

const PERIOD_ROW_SELECT = {
  id: true,
  periodStart: true,
  periodEnd: true,
  deadline: true,
  publishedAt: true,
  periodState: true,
  periodStatus: true,
  archived: true,
  autoPublished: true,
  autoArchived: true,
  weekLabel: true,
} as const satisfies Prisma.ReportSelect;

function buildPeriodListWhere({ states, cursor }: PeriodListFilter): Prisma.ReportWhereInput {
  return {
    periodState: { in: states as PeriodState[] },
    // Keyset, not offset: an unarchived row does not shift later pages.
    ...(cursor && {
      OR: [
        { periodStart: { lt: cursor.periodStart } },
        { periodStart: cursor.periodStart, id: { lt: cursor.id } },
      ],
    }),
  };
}

// Rides the `(periodState, periodStart desc)` composite index so filtering and
// ordering stay on the same access path; progress stays at O(1) round-trips
// regardless of page size.
export async function listPeriodsByState(
  prisma: PrismaService,
  filter: PeriodListFilter,
): Promise<PeriodRowFromRepo[]> {
  const periods = await prisma.report.findMany({
    where: buildPeriodListWhere(filter),
    orderBy: [{ periodStart: "desc" }, { id: "desc" }],
    take: filter.limit,
    select: PERIOD_ROW_SELECT,
  });

  if (periods.length === 0) return [];

  const progress = await fetchProgress(prisma, periods);

  return periods.map((period) => ({
    ...period,
    submittedCount: progress.get(period.id)?.submitted ?? 0,
    totalCount: progress.get(period.id)?.total ?? 0,
  }));
}

// Closed (inclusive) live-range intersect: a.start <= b.end AND a.end >=
// b.start. Historical published/archived rows are outside the database range
// constraint and must not make the friendly precheck stricter than the writer.
// Newest match wins so the gate can name the blocking row's date span.
export async function findOverlappingPeriod(
  prisma: PrismaService,
  input: {
    periodStart: Date;
    periodEnd: Date;
    // Lets the update path re-run the gate without self-conflicting against
    // the row being edited; omitted by create callers, who need no exclusion.
    excludeId?: string;
  },
): Promise<{ id: string; periodStart: Date; periodEnd: Date } | null> {
  const row = await prisma.report.findFirst({
    where: {
      periodState: { in: ["scheduled", "open"] },
      periodStart: { lte: input.periodEnd },
      periodEnd: { gte: input.periodStart },
      ...(input.excludeId ? { NOT: { id: input.excludeId } } : {}),
    },
    orderBy: { periodStart: "desc" },
    select: { id: true, periodStart: true, periodEnd: true },
  });
  return row ?? null;
}

const READ_PERIOD_SELECT = {
  id: true,
  periodStart: true,
  periodEnd: true,
  deadline: true,
  weekLabel: true,
  periodState: true,
} as const satisfies Prisma.ReportSelect;

type PeriodAuditSnapshot = Prisma.ReportGetPayload<{ select: typeof READ_PERIOD_SELECT }>;

// Selection is the audit envelope's `from`-snapshot shape, not the full row.
export async function readPeriodById(
  prisma: PrismaService,
  periodId: string,
): Promise<PeriodAuditSnapshot | null> {
  return prisma.report.findUnique({
    where: { id: periodId },
    select: READ_PERIOD_SELECT,
  });
}

const UNDELETABLE_REPORT_MESSAGE = "Only an open, unarchived draft period can be deleted.";

// Lock the lifecycle row before inspecting lineage. CarryOverExecution
// intentionally uses RESTRICT report FKs, and a concurrent carry-over may
// reference this report as either source or target. The row lock makes
// cleanup and the lifecycle compare-and-delete one atomic ownership point.
async function lockDeletableReport(tx: Prisma.TransactionClient, reportId: string): Promise<void> {
  const locked = await tx.$queryRaw<
    { id: string; status: string; periodStatus: string; archived: boolean }[]
  >`
    SELECT "id", "status", "periodStatus", "archived"
    FROM "Report"
    WHERE "id" = ${reportId}
    FOR UPDATE
  `;
  const current = locked.at(0);
  if (!current) {
    throw new AdminPeriodNotFoundError(`Report ${reportId} not found.`);
  }
  if (current.status !== "draft" || current.periodStatus !== "open" || current.archived) {
    throw new AdminAccessError(UNDELETABLE_REPORT_MESSAGE);
  }
}

// Remove the children inside the caller's transaction before deleting the
// execution rows and the report. This is explicit ownership rather than a
// schema-level cascade, preserving RESTRICT for all other delete paths.
async function deleteCarryOverLineage(
  tx: Prisma.TransactionClient,
  reportId: string,
): Promise<void> {
  const executions = await tx.carryOverExecution.findMany({
    where: {
      OR: [{ sourceReportId: reportId }, { targetReportId: reportId }],
    },
    select: { id: true },
  });
  if (executions.length > 0) {
    const executionIds = executions.map(({ id }) => id);
    await tx.carryOverRecord.deleteMany({
      where: { executionId: { in: executionIds } },
    });
    await tx.carryOverExecution.deleteMany({
      where: { id: { in: executionIds } },
    });
  }
}

async function deleteOpenDraftReport(
  tx: Prisma.TransactionClient,
  reportId: string,
): Promise<void> {
  const deleted = await tx.report.deleteMany({
    where: {
      id: reportId,
      status: "draft",
      periodStatus: "open",
      archived: false,
    },
  });
  if (deleted.count > 0) return;

  // The row was locked and classified earlier. A zero-row result here means a
  // lifecycle writer violated the guarded contract; fail closed.
  throw new AdminAccessError(UNDELETABLE_REPORT_MESSAGE);
}

// Delete only while the same database operation proves that the report is a
// draft, open, and non-archived. The follow-up read is classification only;
// it never authorizes a delete and therefore cannot reopen the TOCTOU window.
export async function deleteReport(prisma: PrismaService, reportId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Report deletion cascades ReminderRule rows. Match restore and every
    // reminder writer by taking the policy locks first, so the FK cascade
    // cannot invert the policy -> report -> rule lock order.
    await lockAllReminderPolicies(tx);
    await lockDeletableReport(tx, reportId);
    await deleteCarryOverLineage(tx, reportId);
    await deleteOpenDraftReport(tx, reportId);
  });
}
