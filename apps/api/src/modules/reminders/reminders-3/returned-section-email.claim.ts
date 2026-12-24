import type { Prisma } from "@prisma/client";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { editableReportLifecycleWhere } from "../../../lib/logger/report-lifecycle.js";
import { returnedSectionQueuePayloadSchema } from "../reminders-editable-report/reminders-queue-payload.js";
import type { ClaimedReturnedSectionEmail } from "./reminders.types.js";

interface ClaimedReturn {
  readonly reportSectionId: string;
  readonly reviewerId: string;
  readonly sectionVersion: number;
}

interface ClaimedRow extends ClaimedReturn {
  readonly recipientEmail: string;
  readonly queuePayload: unknown;
}

interface CurrentLetter {
  readonly recipientEmail: string;
  readonly reason: string;
}

// Each later verdict of a reviewer overwrites the same row, so it tells both
// whether this return still stands and what its latest reason is.
async function readStandingReason(
  tx: Prisma.TransactionClient,
  { reportSectionId, reviewerId, sectionVersion }: ClaimedReturn,
): Promise<string | null> {
  const review = await tx.sectionReview.findUnique({
    where: { reportSectionId_reviewerId: { reportSectionId, reviewerId } },
    select: { verdict: true, judgedVersion: true, comment: true },
  });
  const stands = review?.verdict === "changes_requested" && review.judgedVersion === sectionVersion;
  return stands ? review.comment : null;
}

// The live section version cannot tell this: it also grows while the reporter
// edits the draft. Any reviewer's verdict on a later version replaces the return.
async function hasLaterVerdict(
  tx: Prisma.TransactionClient,
  { reportSectionId, sectionVersion }: ClaimedReturn,
): Promise<boolean> {
  const later = await tx.sectionReview.findFirst({
    where: { reportSectionId, judgedVersion: { gt: sectionVersion } },
    select: { id: true },
  });
  return later !== null;
}

async function readReporterAddress(
  tx: Prisma.TransactionClient,
  { reportSectionId, reviewerId }: ClaimedReturn,
): Promise<string | null> {
  // The period may have been published or archived while the letter waited.
  const section = await tx.reportSection.findUnique({
    where: { id: reportSectionId, report: editableReportLifecycleWhere() },
    select: {
      status: true,
      authorId: true,
      author: { select: { isActive: true, email: true, notificationOptOut: true } },
    },
  });
  if (!section || section.status === "submitted") return null;
  if (section.authorId === reviewerId || !section.author.isActive) return null;
  // The lead may have opted out while the letter waited in the queue.
  if (section.author.notificationOptOut) return null;
  return section.author.email.trim() || null;
}

/**
 * Read at send time, because a letter can wait in the queue through retries or
 * an outage. Returns null when the letter must not be sent.
 */
async function readCurrentLetter(
  tx: Prisma.TransactionClient,
  claimed: ClaimedReturn,
): Promise<CurrentLetter | null> {
  const settings = await tx.appSettings.findUnique({
    where: { id: "singleton" },
    select: { notifyLeadOnReturnedSection: true },
  });
  if (settings?.notifyLeadOnReturnedSection !== true) return null;
  const reason = await readStandingReason(tx, claimed);
  if (reason === null || (await hasLaterVerdict(tx, claimed))) return null;
  const recipientEmail = await readReporterAddress(tx, claimed);
  return recipientEmail === null ? null : { recipientEmail, reason };
}

export async function claimReturnedSectionEmailForSending(
  prisma: PrismaService,
  executionId: string,
): Promise<ClaimedReturnedSectionEmail | null> {
  return prisma.$transaction(async (tx) => {
    const [claimed] = await tx.$queryRaw<ClaimedRow[]>`
      UPDATE "ReturnedSectionEmail"
      SET "status" = 'sending'::"ReminderExecutionStatus",
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${executionId}
        AND "status" = 'pending'::"ReminderExecutionStatus"
      RETURNING "recipientEmail", "queuePayload", "reportSectionId", "reviewerId", "sectionVersion"
    `;
    if (!claimed) return null;
    const stored = returnedSectionQueuePayloadSchema.parse(claimed.queuePayload);
    const current = await readCurrentLetter(tx, claimed);
    if (current === null) {
      await tx.returnedSectionEmail.delete({ where: { id: executionId } });
      return null;
    }
    const { recipientEmail, reason } = current;
    const letter = { recipientEmail, queuePayload: { ...stored, reason } };
    if (recipientEmail !== claimed.recipientEmail || reason !== stored.reason) {
      // The row records the letter that was sent, not the one first queued.
      await tx.returnedSectionEmail.update({ where: { id: executionId }, data: letter });
    }
    return letter;
  });
}
