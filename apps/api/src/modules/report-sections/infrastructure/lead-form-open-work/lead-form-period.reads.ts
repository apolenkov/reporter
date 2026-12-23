import type { Prisma } from "@prisma/client";
import { requirePublishedSnapshot } from "@weeklyreport/report-persistence";
import type { PublishedReportSectionReadModel } from "@weeklyreport/shared";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { requireScopedSnapshotWithSection } from "../published-lineage-interleaving/published-report-scope.js";
import {
  getSectionForPeriod,
  getSectionForPeriodAsGroupPeer,
  type GroupPeerTarget,
  type SectionForPeriodResult,
} from "./lead-form-reopen-eligibility.query.js";

// A frozen section carries its omission buckets inline. They are internal
// scope keys, so they leave the section here and travel beside it; the caller
// publishes only totals scoped to its lens.
function publishedSectionResult(
  { recordOmission, ...section }: PublishedReportSectionReadModel,
  archived: boolean,
): SectionForPeriodResult {
  return {
    section,
    readOnly: true,
    reopenFacts: {
      sectionStatus: section.status,
      periodStatus: "published",
      archived,
      hasPendingReopen: false,
    },
    recordOmission,
  };
}

interface PublishedPeriodReport {
  readonly archived: boolean;
  readonly publishedSnapshot: Prisma.JsonValue;
}

interface OwnSectionKey {
  readonly reportId: string;
  readonly userId: string;
}

interface GroupPeerSectionKey extends GroupPeerTarget {
  readonly reportId: string;
}

function findPeriodReport(tx: Prisma.TransactionClient, reportId: string) {
  return tx.report.findUnique({
    where: { id: reportId },
    select: { periodStatus: true, archived: true, publishedSnapshot: true },
  });
}

export async function getSectionForPeriodRead(
  prisma: PrismaService,
  reportId: string,
  userId: string,
): Promise<SectionForPeriodResult | null> {
  return prisma.$transaction((tx) => getSectionForPeriodInSnapshot(tx, reportId, userId), {
    isolationLevel: "RepeatableRead",
  });
}

async function getOwnPublishedSection(
  tx: Prisma.TransactionClient,
  report: PublishedPeriodReport,
  { reportId, userId }: OwnSectionKey,
): Promise<SectionForPeriodResult | null> {
  const admitted = await tx.publishedSectionScope.findFirst({
    where: { reportId, authorId: userId },
    select: { reportSectionId: true },
  });
  if (!admitted) return null;
  const section = requireScopedSnapshotWithSection(
    requirePublishedSnapshot(report.publishedSnapshot, reportId),
    {
      role: "lead",
      userId,
      viewerGroupAccess: [],
    },
    { mode: "lead-own", sectionId: admitted.reportSectionId },
  ).sections.find(
    (candidate) =>
      candidate.reportSectionId === admitted.reportSectionId && candidate.authorId === userId,
  );
  return section ? publishedSectionResult(section, report.archived) : null;
}

async function getSectionForPeriodInSnapshot(
  tx: Prisma.TransactionClient,
  reportId: string,
  userId: string,
): Promise<SectionForPeriodResult | null> {
  const report = await findPeriodReport(tx, reportId);
  if (report?.periodStatus === "published") {
    return getOwnPublishedSection(tx, report, { reportId, userId });
  }
  return getSectionForPeriod(tx, reportId, userId);
}

async function findReportingGroupId(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string | null> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { reportingGroupId: true },
  });
  return user?.reportingGroupId ?? null;
}

async function getPeerPublishedSection(
  tx: Prisma.TransactionClient,
  report: PublishedPeriodReport,
  { reportId, authorId, peerUserId }: GroupPeerSectionKey,
): Promise<SectionForPeriodResult | null> {
  const groupId = await findReportingGroupId(tx, peerUserId);
  if (!groupId) return null;
  const admitted = await tx.publishedSectionScope.findFirst({
    where: { reportId, authorId, groupId },
    select: { reportSectionId: true },
  });
  if (!admitted) return null;
  const section = requireScopedSnapshotWithSection(
    requirePublishedSnapshot(report.publishedSnapshot, reportId),
    {
      role: "head",
      reportingGroupId: groupId,
      viewerGroupAccess: [],
    },
    { mode: "group", sectionId: admitted.reportSectionId },
  ).sections.find((candidate) => candidate.reportSectionId === admitted.reportSectionId);
  return section ? publishedSectionResult(section, report.archived) : null;
}

async function getPeerSectionForPeriodInSnapshot(
  tx: Prisma.TransactionClient,
  reportId: string,
  target: GroupPeerTarget,
): Promise<SectionForPeriodResult | null> {
  const report = await findPeriodReport(tx, reportId);
  if (report?.periodStatus === "published") {
    return getPeerPublishedSection(tx, report, { reportId, ...target });
  }
  return getSectionForPeriodAsGroupPeer(tx, reportId, target);
}

export async function getSectionForPeriodAsGroupPeerRead(
  prisma: PrismaService,
  reportId: string,
  target: GroupPeerTarget,
): Promise<SectionForPeriodResult | null> {
  return prisma.$transaction((tx) => getPeerSectionForPeriodInSnapshot(tx, reportId, target), {
    isolationLevel: "RepeatableRead",
  });
}
