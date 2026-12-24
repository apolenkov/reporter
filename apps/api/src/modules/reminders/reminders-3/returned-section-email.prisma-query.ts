import type { Prisma, ReturnedSectionEmail as PrismaReturnedSectionEmail } from "@prisma/client";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { errorMessage as normalizeErrorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import { editableReportLifecycleWhere } from "../../../lib/logger/report-lifecycle.js";
import { UNCERTAIN_DELIVERY_ERROR } from "../reminders-editable-report/reminders-execution.prisma-query.js";
import { returnedSectionQueuePayloadSchema } from "../reminders-editable-report/reminders-queue-payload.js";
import { formatPeriodLabel } from "../reminders-queue-payload/reminders-row-mappers.js";
import type {
  ClaimedReturnedSectionEmail,
  ReminderReturnedSectionQueuePayload,
  ReturnedSectionEmailCandidate,
  ReturnedSectionEmailContext,
  ReturnedSectionEmailRecord,
  ReturnedSectionEmailRecordResult,
} from "./reminders.types.js";

const STUCK_QUEUED_BATCH_SIZE = 100;

function toRecord(row: PrismaReturnedSectionEmail): ReturnedSectionEmailRecord {
  return {
    id: row.id,
    reportSectionId: row.reportSectionId,
    reviewerId: row.reviewerId,
    sectionVersion: row.sectionVersion,
    recipientEmail: row.recipientEmail,
    dedupeKey: row.dedupeKey,
    status: row.status,
    sentAt: row.sentAt,
    errorMessage: row.error,
    queuePayload: returnedSectionQueuePayloadSchema.parse(row.queuePayload),
  };
}

type ContextRequest = Pick<ReturnedSectionEmailCandidate, "reportSectionId" | "reviewerId">;

function readContextRows(prisma: PrismaService, input: ContextRequest) {
  return Promise.all([
    prisma.appSettings.findUnique({
      where: { id: "singleton" },
      select: { notifyLeadOnReturnedSection: true },
    }),
    prisma.reportSection.findUnique({
      where: { id: input.reportSectionId },
      select: {
        id: true,
        status: true,
        report: { select: { id: true, periodStart: true, periodEnd: true } },
        author: { select: { id: true, name: true, email: true, isActive: true } },
      },
    }),
    prisma.user.findUnique({
      where: { id: input.reviewerId },
      select: { name: true, role: true },
    }),
  ]);
}

export async function queryReturnedSectionEmailContext(
  prisma: PrismaService,
  input: ContextRequest,
): Promise<ReturnedSectionEmailContext | null> {
  const [settings, section, reviewer] = await readContextRows(prisma, input);
  if (!settings) {
    throw new Error(
      "AppSettings singleton row 'singleton' is missing — apply the canonical init migration or restore the row.",
    );
  }
  if (!section || !reviewer) return null;
  return {
    settingsEnabled: settings.notifyLeadOnReturnedSection,
    reportSectionId: section.id,
    sectionStatus: section.status,
    reportId: section.report.id,
    reportPeriod: formatPeriodLabel(section.report.periodStart, section.report.periodEnd),
    lead: section.author,
    reviewerName: reviewer.name,
    reviewerRole: reviewer.role,
  };
}

export const RETURNED_SECTION_EMAIL_ACTION_PROCEDURE = "review.returnedSectionEmail";

export async function recordReturnedSectionEmailAction(
  prisma: PrismaService,
  candidate: ReturnedSectionEmailCandidate,
  correlationId: string,
): Promise<void> {
  await prisma.userActionLog.create({
    data: {
      userId: candidate.reviewerId,
      role: candidate.reviewerRole,
      procedure: RETURNED_SECTION_EMAIL_ACTION_PROCEDURE,
      targetId: candidate.reportSectionId,
      status: "success",
      reason: null,
      ip: null,
      correlationId,
      durationMs: 0,
    },
  });
}

export async function insertReturnedSectionEmailOnConflict(
  prisma: PrismaService,
  candidate: ReturnedSectionEmailCandidate,
  payload: ReminderReturnedSectionQueuePayload,
): Promise<ReturnedSectionEmailRecordResult> {
  const validatedPayload = returnedSectionQueuePayloadSchema.parse(payload);
  const inserted = await prisma.returnedSectionEmail.createMany({
    data: {
      id: candidate.id,
      reportSectionId: candidate.reportSectionId,
      reviewerId: candidate.reviewerId,
      sectionVersion: candidate.sectionVersion,
      recipientEmail: candidate.recipientEmail,
      dedupeKey: candidate.dedupeKey,
      status: "pending",
      queuePayload: validatedPayload,
    },
    skipDuplicates: true,
  });
  const row = await prisma.returnedSectionEmail.findUnique({
    where: { dedupeKey: candidate.dedupeKey },
  });
  if (!row) {
    throw new Error("Returned section email insert conflicted without a matching dedupe row.");
  }
  return { record: toRecord(row), outcome: inserted.count === 1 ? "created" : "deduplicated" };
}

function sectionAllowsReturnedSectionEmail(
  section: {
    readonly status: string;
    readonly authorId: string;
    readonly author: { readonly isActive: boolean; readonly email: string };
  },
  reviewerId: string,
): boolean {
  return (
    section.status !== "submitted" &&
    section.authorId !== reviewerId &&
    section.author.isActive &&
    section.author.email.trim().length > 0
  );
}

interface ClaimedReturn {
  readonly reportSectionId: string;
  readonly reviewerId: string;
  readonly sectionVersion: number;
}

interface ClaimedRow extends ClaimedReturn {
  readonly recipientEmail: string;
  readonly queuePayload: unknown;
}

// A later return of the same section carries the current reason. The live section
// version cannot tell: it also grows while the reporter edits the draft. A later
// return has no letter row when the setting was off or the reporter disabled at
// that moment, so the verdicts are read as well.
async function hasLaterReturn(
  tx: Prisma.TransactionClient,
  claimed: ClaimedReturn,
): Promise<boolean> {
  const laterLetter = await tx.returnedSectionEmail.findFirst({
    where: {
      reportSectionId: claimed.reportSectionId,
      sectionVersion: { gt: claimed.sectionVersion },
    },
    select: { id: true },
  });
  if (laterLetter !== null) return true;
  const laterVerdict = await tx.sectionReview.findFirst({
    where: {
      reportSectionId: claimed.reportSectionId,
      verdict: "changes_requested",
      judgedVersion: { gt: claimed.sectionVersion },
    },
    select: { id: true },
  });
  return laterVerdict !== null;
}

/**
 * Read at send time, because a letter can wait in the queue through retries or
 * an outage. Returns the section author's current address, or null when the
 * letter must not be sent.
 */
async function readSendAddress(
  tx: Prisma.TransactionClient,
  claimed: ClaimedReturn,
): Promise<string | null> {
  const settings = await tx.appSettings.findUnique({
    where: { id: "singleton" },
    select: { notifyLeadOnReturnedSection: true },
  });
  if (settings?.notifyLeadOnReturnedSection !== true) return null;
  if (await hasLaterReturn(tx, claimed)) return null;
  // The period may have been published or archived while the letter waited.
  const section = await tx.reportSection.findUnique({
    where: { id: claimed.reportSectionId, report: editableReportLifecycleWhere() },
    select: {
      status: true,
      authorId: true,
      author: { select: { isActive: true, email: true } },
    },
  });
  if (!section || !sectionAllowsReturnedSectionEmail(section, claimed.reviewerId)) return null;
  return section.author.email.trim();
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
    const queuePayload = returnedSectionQueuePayloadSchema.parse(claimed.queuePayload);
    const recipientEmail = await readSendAddress(tx, claimed);
    if (recipientEmail === null) {
      await tx.returnedSectionEmail.delete({ where: { id: executionId } });
      return null;
    }
    if (recipientEmail !== claimed.recipientEmail) {
      // The row records where the letter went, not the address at return time.
      await tx.returnedSectionEmail.update({
        where: { id: executionId },
        data: { recipientEmail },
      });
    }
    return { recipientEmail, queuePayload };
  });
}

export async function markReturnedSectionEmailSent(
  prisma: PrismaService,
  executionId: string,
  sentAt: Date,
): Promise<boolean> {
  const result = await prisma.returnedSectionEmail.updateMany({
    where: { id: executionId, status: "sending" },
    data: { status: "sent", sentAt, error: null },
  });
  return result.count > 0;
}

export async function markReturnedSectionEmailFailed(
  prisma: PrismaService,
  executionId: string,
  failureMessage: string,
): Promise<void> {
  await prisma.returnedSectionEmail.updateMany({
    where: { id: executionId, status: { in: ["pending", "sending"] } },
    data: { status: "failed", error: normalizeErrorMessage(failureMessage) },
  });
}

export async function releaseReturnedSectionEmailClaim(
  prisma: PrismaService,
  executionId: string,
): Promise<void> {
  await prisma.returnedSectionEmail.updateMany({
    where: { id: executionId, status: "sending" },
    data: { status: "pending" },
  });
}

export async function listStuckQueuedReturnedSectionEmails(
  prisma: PrismaService,
  olderThan: Date,
): Promise<ReturnedSectionEmailRecord[]> {
  const rows = await prisma.returnedSectionEmail.findMany({
    where: { status: "pending", createdAt: { lt: olderThan } },
    orderBy: [{ createdAt: "asc" }],
    take: STUCK_QUEUED_BATCH_SIZE,
  });
  return rows.map(toRecord);
}

export async function markStuckSendingReturnedSectionUncertain(
  prisma: PrismaService,
  olderThan: Date,
): Promise<number> {
  const result = await prisma.returnedSectionEmail.updateMany({
    where: { status: "sending", updatedAt: { lt: olderThan } },
    data: { status: "failed", error: UNCERTAIN_DELIVERY_ERROR },
  });
  return result.count;
}
