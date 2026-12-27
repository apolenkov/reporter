import type { ReturnedSectionEmail as PrismaReturnedSectionEmail } from "@prisma/client";
import type { z } from "zod";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { errorMessage as normalizeErrorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import { UNCERTAIN_DELIVERY_ERROR } from "../reminders-editable-report/reminders-execution.prisma-query.js";
import { returnedSectionQueuePayloadSchema } from "../reminders-editable-report/reminders-queue-payload.js";
import { formatPeriodLabel } from "../reminders-queue-payload/reminders-row-mappers.js";
import type {
  ReminderReturnedSectionQueuePayload,
  ReturnedSectionEmailCandidate,
  ReturnedSectionEmailContext,
  ReturnedSectionEmailRecord,
  ReturnedSectionEmailRecordResult,
  StuckReturnedSectionEmails,
} from "./reminders.types.js";

const STUCK_QUEUED_BATCH_SIZE = 100;

type StoredPayload = z.infer<typeof returnedSectionQueuePayloadSchema>;

function toRecord(
  row: PrismaReturnedSectionEmail,
  queuePayload: ReminderReturnedSectionQueuePayload,
): ReturnedSectionEmailRecord {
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
    queuePayload,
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
        author: {
          select: { id: true, name: true, email: true, isActive: true, notificationOptOut: true },
        },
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

// Called only after the CAS turned the row `sent`, so the journal records the
// delivery fact, never the queue wish. The row keeps the reviewer and their role
// of the return; a letter stored before the role was kept is journalled without one.
export async function recordReturnedSectionEmailAction(
  prisma: PrismaService,
  executionId: string,
  correlationId: string,
): Promise<void> {
  const letter = await prisma.returnedSectionEmail.findUnique({
    where: { id: executionId },
    select: { reviewerId: true, reportSectionId: true, queuePayload: true },
  });
  if (!letter) return;
  const stored = returnedSectionQueuePayloadSchema.safeParse(letter.queuePayload);
  await prisma.userActionLog.create({
    data: {
      userId: letter.reviewerId,
      role: stored.data?.reviewerRole ?? null,
      procedure: RETURNED_SECTION_EMAIL_ACTION_PROCEDURE,
      targetId: letter.reportSectionId,
      status: "success",
      reason: null,
      ip: null,
      correlationId,
      durationMs: 0,
    },
  });
}

// The reviewer returned the same version anew after its letter failed, so that
// letter is queued again; a waiting, claimed or sent one is left as is.
async function reviveFailedLetter(
  prisma: PrismaService,
  { dedupeKey, recipientEmail }: ReturnedSectionEmailCandidate,
  queuePayload: StoredPayload,
): Promise<boolean> {
  const revived = await prisma.returnedSectionEmail.updateMany({
    where: { dedupeKey, status: "failed" },
    data: { status: "pending", error: null, recipientEmail, queuePayload },
  });
  return revived.count === 1;
}

async function writeLetter(
  prisma: PrismaService,
  candidate: ReturnedSectionEmailCandidate,
  queuePayload: StoredPayload,
): Promise<ReturnedSectionEmailRecordResult["outcome"]> {
  const inserted = await prisma.returnedSectionEmail.createMany({
    data: {
      id: candidate.id,
      reportSectionId: candidate.reportSectionId,
      reviewerId: candidate.reviewerId,
      sectionVersion: candidate.sectionVersion,
      recipientEmail: candidate.recipientEmail,
      dedupeKey: candidate.dedupeKey,
      status: "pending",
      queuePayload,
    },
    skipDuplicates: true,
  });
  if (inserted.count === 1) return "created";
  return (await reviveFailedLetter(prisma, candidate, queuePayload)) ? "revived" : "deduplicated";
}

export async function insertReturnedSectionEmailOnConflict(
  prisma: PrismaService,
  candidate: ReturnedSectionEmailCandidate,
  payload: ReminderReturnedSectionQueuePayload,
): Promise<ReturnedSectionEmailRecordResult> {
  const validatedPayload = returnedSectionQueuePayloadSchema.parse(payload);
  const outcome = await writeLetter(prisma, candidate, validatedPayload);
  const row = await prisma.returnedSectionEmail.findUnique({
    where: { dedupeKey: candidate.dedupeKey },
  });
  if (!row) {
    throw new Error("Returned section email insert conflicted without a matching dedupe row.");
  }
  return {
    record: toRecord(row, returnedSectionQueuePayloadSchema.parse(row.queuePayload)),
    outcome,
  };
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
): Promise<StuckReturnedSectionEmails> {
  const rows = await prisma.returnedSectionEmail.findMany({
    // Not createdAt: a revived or released letter is old but has just been queued.
    where: { status: "pending", updatedAt: { lt: olderThan } },
    orderBy: [{ updatedAt: "asc" }],
    take: STUCK_QUEUED_BATCH_SIZE,
  });
  const records: ReturnedSectionEmailRecord[] = [];
  const unreadableIds: string[] = [];
  for (const row of rows) {
    const payload = returnedSectionQueuePayloadSchema.safeParse(row.queuePayload);
    if (payload.success) records.push(toRecord(row, payload.data));
    else unreadableIds.push(row.id);
  }
  return { records, unreadableIds };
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
