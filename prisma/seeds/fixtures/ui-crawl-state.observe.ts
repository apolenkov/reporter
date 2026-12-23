import assert from "node:assert/strict";

import type { PrismaClient, Report, ReportSection, SectionReview } from "@prisma/client";
import { parsePublishedSnapshot } from "@weeklyreport/report-persistence";
import { currentPeriodLifecycleSchema, type PublishedReportSnapshot } from "@weeklyreport/shared";

import type { CrawlStateManifest } from "../../../scripts/ui-crawl/states/states.ts";
import { ACTIVE_REPORT_ID, HEAD_USER_ID, LEAD_1_ID } from "../support/seed-constants.js";

interface ObservationSources {
  readonly report: Report;
  readonly section: ReportSection;
  readonly snapshot: PublishedReportSnapshot | null;
  readonly review: SectionReview | undefined;
}

async function assertPublishedFixture(
  prisma: PrismaClient,
  report: Report,
  snapshot: PublishedReportSnapshot | null,
): Promise<void> {
  assert(
    snapshot !== null && snapshot.sections.length > 0,
    "Published fixture needs a populated frozen snapshot",
  );
  assert.equal(snapshot.reportId, report.id);
  assert(
    snapshot.sections.some((entry) => entry.authorId === LEAD_1_ID),
    "The primary Lead must be present in the publication",
  );
  assert(
    (await prisma.publishedSectionScope.count({
      where: { reportId: report.id },
    })) > 0,
  );
}

function assertReturnedVerdict(section: ReportSection, review: SectionReview): void {
  assert.equal(review.judgedVersion, section.version, "The returned verdict must be current");
  assert.equal(section.revokedBy, HEAD_USER_ID);
  assert(section.revokedAt !== null);
}

function describeObservedState({
  report,
  section,
  snapshot,
  review,
}: ObservationSources): CrawlStateManifest["observed"] {
  return {
    periodState: report.periodState,
    status: report.status,
    periodStatus: report.periodStatus,
    archived: report.archived,
    sectionStatus: section.status,
    sectionVersion: section.version,
    hasPublishedSnapshot: snapshot !== null,
    reviewVerdict: review?.verdict ?? null,
    reviewComment: review?.comment ?? null,
  };
}

/** Reads the prepared fixture back and refuses a state the database does not confirm. */
export async function observeState(
  prisma: PrismaClient,
): Promise<Pick<CrawlStateManifest, "sectionId" | "observed">> {
  const report = await prisma.report.findUniqueOrThrow({
    where: { id: ACTIVE_REPORT_ID },
  });
  currentPeriodLifecycleSchema.parse(report);
  const section = await prisma.reportSection.findUniqueOrThrow({
    where: {
      reportId_authorId: { reportId: ACTIVE_REPORT_ID, authorId: LEAD_1_ID },
    },
    include: { sectionReviews: true },
  });
  const snapshot = parsePublishedSnapshot(report.publishedSnapshot);
  if (report.status === "published") {
    await assertPublishedFixture(prisma, report, snapshot);
  }
  const review = section.sectionReviews.find((entry) => entry.reviewerId === HEAD_USER_ID);
  if (review) {
    assertReturnedVerdict(section, review);
  }
  assert.equal(section.submittedAt !== null, section.status === "submitted");
  return {
    sectionId: section.id,
    observed: describeObservedState({ report, section, snapshot, review }),
  };
}
