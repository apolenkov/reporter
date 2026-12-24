import type { Prisma } from "@prisma/client";
import type { ReportSectionStatus } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { replacePendingReturnedSectionReason } from "../../reminders/index.js";
import { applyRevokeTransition } from "../../report-sections/index.js";
import {
  ReviewConstraintError,
  ReviewNotFoundError,
  ReviewVersionConflictError,
} from "../application/review.service.js";
import type { PostVerdictParams } from "../application/review-actions.service.js";
import {
  assertReviewEntitlementByUserId,
  lockEditableReport,
  lockReviewUsers,
} from "./review-lead-discussion/review-write-gate.js";

// Version lock as a guarded WRITE, not a plain read: the no-op update row-locks
// the section, so a concurrent re-submit either committed first (zero rows) or
// blocks; a zero-row match rejects the verdict and the tx rolls back.
async function lockSectionVersion(
  tx: Prisma.TransactionClient,
  sectionId: string,
  expectedVersion: number,
): Promise<void> {
  const { count } = await tx.reportSection.updateMany({
    where: { id: sectionId, version: expectedVersion },
    data: { version: expectedVersion },
  });
  if (count === 0) {
    throw new ReviewVersionConflictError(
      "The section changed since you opened it; reload and re-decide.",
    );
  }
}

async function upsertVerdict(
  tx: Prisma.TransactionClient,
  params: PostVerdictParams,
): Promise<void> {
  await tx.sectionReview.upsert({
    where: {
      reportSectionId_reviewerId: {
        reportSectionId: params.sectionId,
        reviewerId: params.reviewerId,
      },
    },
    create: {
      reportSectionId: params.sectionId,
      reviewerId: params.reviewerId,
      verdict: params.verdict,
      judgedVersion: params.expectedVersion,
      comment: params.comment ?? null,
    },
    update: {
      verdict: params.verdict,
      judgedVersion: params.expectedVersion,
      // null on approval so a stale reason never outlives a later verdict.
      comment: params.comment ?? null,
    },
  });
}

// changes_requested un-submits a still-submitted section by REUSING the head's
// revoke transition; the version guard adds the optimistic lock, and the
// transition is atomic with the verdict upsert (transitions once).
async function unsubmitOnChangesRequested(
  tx: Prisma.TransactionClient,
  params: PostVerdictParams,
  currentStatus: ReportSectionStatus,
): Promise<boolean> {
  if (params.verdict !== "changes_requested" || currentStatus !== "submitted") {
    return false;
  }
  const count = await applyRevokeTransition(tx, params.sectionId, {
    revokedBy: params.reviewerId,
    scope: {},
    expectedVersion: params.expectedVersion,
  });
  return count > 0;
}

const SECTION_GONE = "The section no longer exists; a verdict cannot be recorded.";

interface SectionOwner {
  readonly reportId: string;
  readonly authorId: string;
}

async function lockSectionOwner(
  tx: Prisma.TransactionClient,
  params: PostVerdictParams,
): Promise<SectionOwner> {
  const before = await tx.reportSection.findUnique({
    where: { id: params.sectionId },
    select: {
      reportId: true,
      authorId: true,
    },
  });
  if (!before) {
    throw new ReviewNotFoundError(SECTION_GONE);
  }
  await lockReviewUsers(tx, [params.reviewerId, before.authorId]);
  await lockEditableReport(tx, before.reportId);
  return before;
}

interface LockedSection {
  readonly status: ReportSectionStatus;
  readonly groupId: string;
}

// Re-reads under the locks and refuses a section that moved or changed hands.
async function recheckLockedSection(
  tx: Prisma.TransactionClient,
  sectionId: string,
  before: SectionOwner,
): Promise<LockedSection> {
  const section = await tx.reportSection.findUnique({
    where: { id: sectionId },
    select: {
      status: true,
      reportId: true,
      authorId: true,
      author: { select: { reportingGroupId: true } },
    },
  });
  if (section?.reportId !== before.reportId) {
    throw new ReviewNotFoundError(SECTION_GONE);
  }
  if (section.authorId !== before.authorId) {
    throw new ReviewConstraintError("The section owner changed; reload and re-decide.");
  }
  if (!section.author.reportingGroupId) {
    throw new ReviewNotFoundError("Review group not found.");
  }
  return { status: section.status, groupId: section.author.reportingGroupId };
}

export function writeVerdict(
  prisma: PrismaService,
  params: PostVerdictParams,
): Promise<{ unsubmitted: boolean }> {
  return prisma.$transaction(async (tx) => {
    const owner = await lockSectionOwner(tx, params);
    const { status, groupId } = await recheckLockedSection(tx, params.sectionId, owner);
    await assertReviewEntitlementByUserId(tx, params.reviewerId, groupId);
    await lockSectionVersion(tx, params.sectionId, params.expectedVersion);
    await upsertVerdict(tx, params);
    if (params.verdict === "changes_requested" && params.comment !== undefined) {
      await replacePendingReturnedSectionReason(tx, {
        reportSectionId: params.sectionId,
        reviewerId: params.reviewerId,
        sectionVersion: params.expectedVersion,
        reason: params.comment,
      });
    }
    return {
      unsubmitted: await unsubmitOnChangesRequested(tx, params, status),
    };
  });
}
