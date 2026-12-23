import type { Prisma } from "@prisma/client";
import {
  mapPrismaToReportSection,
  reportSectionFullInclude,
  toRecordOmission,
} from "@weeklyreport/report-persistence";

import type { ReopenEligibilityFacts, SectionForPeriodRead } from "../../domain/lead-form-shared";

type PrismaReader = Prisma.TransactionClient;

// Shared Prisma include for `getSectionForPeriod` and its group-scoped twin —
// one contract, so a query change (e.g. a new reopen-lifecycle field) lands in
// both reads together.
const sectionForPeriodInclude = {
  ...reportSectionFullInclude,
  report: { select: { periodStatus: true, archived: true } },
  // Does this section already hold a pending reopen request? Drives
  // `canRequestReopen` (one-pending rule).
  reopenRequests: {
    where: { status: "pending" },
    select: { id: true },
    take: 1,
  },
} as const satisfies Prisma.ReportSectionInclude;

type SectionForPeriodRow = Prisma.ReportSectionGetPayload<{
  include: typeof sectionForPeriodInclude;
}>;

export type SectionForPeriodResult = SectionForPeriodRead;

export interface GroupPeerTarget {
  readonly authorId: string;
  readonly peerUserId: string;
}

const reopenContextSelect = {
  authorId: true,
  status: true,
  report: { select: { periodStatus: true, archived: true } },
  reopenRequests: {
    where: { status: "pending" },
    select: { id: true },
    take: 1,
  },
} as const satisfies Prisma.ReportSectionSelect;

// Shared mapping for `getSectionForPeriod` and its group-scoped twin — both
// share `sectionForPeriodInclude`, so the row shape and derived
// `readOnly`/`reopenFacts` are computed exactly once.
function mapSectionForPeriodRow(row: SectionForPeriodRow): SectionForPeriodResult {
  const section = mapPrismaToReportSection(row);
  const { report, reopenRequests } = row;

  // A 'reopened' period is editable again (the whole point of the state), so
  // it is read-write alongside 'open'. 'published'/'archived' stay read-only —
  // archiving does not move periodStatus, so `archived` must gate explicitly.
  const readOnly =
    report.archived || (report.periodStatus !== "open" && report.periodStatus !== "reopened");

  const reopenFacts: ReopenEligibilityFacts = {
    sectionStatus: section.status,
    periodStatus: report.periodStatus,
    archived: report.archived,
    hasPendingReopen: reopenRequests.length > 0,
  };

  // Counted from the same row the complete projection came from, so the
  // content and what it leaves out describe one read.
  return {
    section,
    readOnly,
    reopenFacts,
    recordOmission: toRecordOmission(row),
  };
}

export async function getSectionForPeriod(
  prisma: PrismaReader,
  reportId: string,
  userId: string,
): Promise<SectionForPeriodResult | null> {
  const row = await prisma.reportSection.findUnique({
    where: { reportId_authorId: { reportId, authorId: userId } },
    include: sectionForPeriodInclude,
  });

  if (!row) {
    return null;
  }

  return mapSectionForPeriodRow(row);
}

// Atomic head cross-author read: the group predicate is folded into this one
// `findFirst`, so membership + section come from a single snapshot, closing the
// reassignment race a separate assertHeadTargetInGroup pre-check leaves open.
export async function getSectionForPeriodAsGroupPeer(
  prisma: PrismaReader,
  reportId: string,
  { authorId, peerUserId }: GroupPeerTarget,
): Promise<SectionForPeriodResult | null> {
  const row = await prisma.reportSection.findFirst({
    where: {
      reportId,
      authorId,
      author: { reportingGroup: { users: { some: { id: peerUserId } } } },
    },
    include: sectionForPeriodInclude,
  });

  if (!row) {
    return null;
  }

  return mapSectionForPeriodRow(row);
}

export async function getSectionReopenContext(
  prisma: PrismaReader,
  sectionId: string,
): Promise<{ authorId: string; facts: ReopenEligibilityFacts } | null> {
  const row = await prisma.reportSection.findUnique({
    where: { id: sectionId },
    select: reopenContextSelect,
  });

  if (!row) {
    return null;
  }

  return {
    authorId: row.authorId,
    facts: {
      sectionStatus: row.status,
      periodStatus: row.report.periodStatus,
      archived: row.report.archived,
      hasPendingReopen: row.reopenRequests.length > 0,
    },
  };
}
