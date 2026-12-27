import {
  type AdminReminderExecution,
  reminderDeadlinePayloadSchema,
  reminderEscalationPayloadSchema,
  type ReminderQueuePayload,
  reminderQueuePayloadSchema,
  reminderReturnedSectionPayloadSchema,
  type Role,
  roleSchema,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { JobTraceContext } from "../../../lib/dev-auth-fence/job-trace-context.js";
import { ReminderDomainError } from "../reminders/reminders.errors.js";
import type {
  DeadlineReminderPayload,
  EscalationReminderPayload,
  ReminderExecutionPayload,
  ReminderReturnedSectionQueuePayload,
  RemindersRepository,
  ReturnedSectionEmailPayload,
} from "../reminders-3/reminders.types.js";

export { type ReminderQueuePayload, reminderQueuePayloadSchema };

export function buildPersistedQueuePayload(
  payload: ReminderExecutionPayload,
): ReminderQueuePayload {
  return reminderQueuePayloadSchema.parse({
    ...payload,
    contractVersion: 1,
  });
}

export const returnedSectionQueuePayloadSchema = reminderReturnedSectionPayloadSchema
  // The reviewer's role at the return, for the journal only; older rows lack it.
  .extend({ contractVersion: z.literal(1), reviewerRole: roleSchema.optional() })
  .strict();

export function buildPersistedReturnedSectionPayload(
  payload: ReturnedSectionEmailPayload,
  reviewerRole: Role,
): ReminderReturnedSectionQueuePayload {
  return returnedSectionQueuePayloadSchema.parse({
    ...payload,
    contractVersion: 1,
    reviewerRole,
  });
}

// The worker-facing job shapes, built here and consumed by the email-reminder
// processor; keeping the union concrete preserves the per-kind fields instead
// of erasing them to a generic object the worker would have to re-derive.
interface ReminderQueueEnvelope {
  readonly contractVersion: 1;
  readonly executionId: string;
  readonly recipientEmail: string;
}
interface DeadlineQueueData extends DeadlineReminderPayload, ReminderQueueEnvelope {}
interface EscalationQueueData extends EscalationReminderPayload, ReminderQueueEnvelope {}
interface ReturnedSectionQueueData extends ReturnedSectionEmailPayload, ReminderQueueEnvelope {}
export type ReminderQueueJobData =
  DeadlineQueueData | EscalationQueueData | ReturnedSectionQueueData;

const jobEnvelopeFields = {
  contractVersion: z.literal(1),
  executionId: z.string().min(1),
  recipientEmail: z.string().min(1),
  traceparent: z.string().min(1).optional(),
  tracestate: z.string().min(1).optional(),
  correlationId: z.string().min(1).optional(),
} as const;

const reminderQueueJobDataSchema = z.discriminatedUnion("kind", [
  reminderDeadlinePayloadSchema.extend(jobEnvelopeFields).strict(),
  reminderEscalationPayloadSchema.extend(jobEnvelopeFields).strict(),
  reminderReturnedSectionPayloadSchema.extend(jobEnvelopeFields).strict(),
]);

export type ReminderQueueJobEnvelope = ReminderQueueJobData & JobTraceContext;

export function parseReminderQueueJobData(value: unknown): ReminderQueueJobEnvelope {
  return reminderQueueJobDataSchema.parse(value) as ReminderQueueJobEnvelope;
}

// Missing period label is a domain error — never a silently empty subject.
export async function requireRulePeriodLabel(
  repository: Pick<RemindersRepository, "getRulePeriodLabel">,
  ruleId: string,
): Promise<string> {
  const reportPeriod = await repository.getRulePeriodLabel(ruleId);
  if (!reportPeriod) {
    throw new ReminderDomainError(`Reminder rule ${ruleId} has no report period.`);
  }
  return reportPeriod;
}

// Deadline/escalation carry the rich template fields plus the brand snapshot.
export function buildQueuePayload(
  execution: AdminReminderExecution,
  recipientEmail: string,
  payload: ReminderExecutionPayload,
): ReminderQueueJobData {
  return buildReminderQueueJobData(execution.id, recipientEmail, payload);
}

function scheduledJobData(
  envelope: ReminderQueueEnvelope,
  payload: ReminderExecutionPayload,
): ReminderQueueJobData {
  if (payload.kind === "deadline") {
    return {
      ...envelope,
      kind: "deadline",
      cycleDate: payload.cycleDate,
      leadName: payload.leadName,
      reportPeriod: payload.reportPeriod,
      deadlineIso: payload.deadlineIso,
      sectionUrl: payload.sectionUrl,
      organization: payload.organization,
    };
  }
  return {
    ...envelope,
    kind: "escalation",
    headName: payload.headName,
    cycleDate: payload.cycleDate,
    reportPeriod: payload.reportPeriod,
    dashboardUrl: payload.dashboardUrl,
    lateLeads: payload.lateLeads,
    organization: payload.organization,
  };
}

export function buildReminderQueueJobData(
  executionId: string,
  recipientEmail: string,
  payload: ReminderExecutionPayload | ReturnedSectionEmailPayload,
): ReminderQueueJobData {
  const envelope = { contractVersion: 1, executionId, recipientEmail } as const;
  if (payload.kind === "returnedSection") {
    return {
      ...envelope,
      kind: "returnedSection",
      leadName: payload.leadName,
      reviewerName: payload.reviewerName,
      reportPeriod: payload.reportPeriod,
      reason: payload.reason,
      sectionUrl: payload.sectionUrl,
      organization: payload.organization,
    };
  }
  return scheduledJobData(envelope, payload);
}
