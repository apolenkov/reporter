import {
  type AdminReminderExecution,
  adminReminderExecutionSchema,
  type AdminReminderRule,
} from "@weeklyreport/shared";

import { errorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import type { AppLogger } from "../../../lib/logger/logger";
import type {
  ReminderEnqueueOptions,
  RemindersEnqueuer,
  RemindersTelemetry,
} from "../reminders/reminders.ports.js";
import type {
  ReminderExecutionPayload,
  ReminderExecutionRecordResult,
  ReminderExecutionResult,
} from "../reminders-3/reminders.types.js";
import { resolveReminderDedupeKey } from "../reminders-dedupe-key.js";
import {
  buildQueuePayload,
  type ReminderQueueJobData,
  type ReminderQueuePayload,
} from "./reminders-queue-payload.js";

export interface EnqueueContext {
  readonly queue: RemindersEnqueuer;
  readonly telemetry: RemindersTelemetry;
  readonly logger: AppLogger;
  readonly markExecutionFailed: (id: string, message: string) => Promise<void>;
}

export function buildExecutionCandidate(
  rule: AdminReminderRule,
  recipientEmail: string,
  payload: ReminderExecutionPayload,
): AdminReminderExecution {
  return adminReminderExecutionSchema.parse({
    id: crypto.randomUUID(),
    ruleId: rule.id,
    reportId: rule.reportId,
    dedupeKey: resolveReminderDedupeKey(rule, recipientEmail, payload),
    status: "queued",
    scheduledFor: rule.fireAt,
    sentAt: null,
    recipientEmail,
    errorMessage: null,
  });
}

interface JobPlacement {
  /** Defaults to the execution id. */
  readonly jobId?: string | undefined;
  readonly options?: ReminderEnqueueOptions;
}

async function addJob(
  ctx: EnqueueContext,
  data: ReminderQueueJobData,
  placement: JobPlacement = {},
): Promise<void> {
  const { jobId = data.executionId, options } = placement;
  await ctx.queue.enqueue(jobId, data, { ...options, context: ctx.telemetry.captureJobContext() });
}

// Sync enqueue throws become terminal failed (not swallowed) so queued rows
// without a job never linger; not rethrown so the tick continues.
async function enqueueOrMarkFailed(
  ctx: EnqueueContext,
  execution: AdminReminderExecution,
  message: {
    readonly recipientEmail: string;
    readonly payload: ReminderQueuePayload;
    readonly jobId?: string | undefined;
  },
): Promise<AdminReminderExecution> {
  try {
    const data = buildQueuePayload(execution, message.recipientEmail, message.payload);
    await addJob(ctx, data, { jobId: message.jobId });
    ctx.logger.info("enqueued email reminder job", {
      executionId: execution.id,
    });
    return execution;
  } catch (error: unknown) {
    const message = errorMessage(error);
    ctx.logger.error("failed to enqueue email reminder job", {
      executionId: execution.id,
      error: message,
    });
    await ctx.markExecutionFailed(execution.id, message);
    return adminReminderExecutionSchema.parse({
      ...execution,
      status: "failed",
      errorMessage: message,
    });
  }
}

interface ExecutionRecorder {
  readonly insertExecutionOnConflict: (
    execution: AdminReminderExecution,
    payload: ReminderQueuePayload,
    allowFailedRevival?: boolean,
  ) => Promise<ReminderExecutionRecordResult>;
}

export async function recordExecutionOnConflict(
  repository: ExecutionRecorder,
  record: {
    readonly candidate: AdminReminderExecution;
    readonly payload: ReminderQueuePayload;
    readonly allowFailedRevival?: boolean;
  },
): Promise<ReminderExecutionRecordResult> {
  const { candidate, payload, allowFailedRevival } = record;
  return repository.insertExecutionOnConflict(candidate, payload, allowFailedRevival);
}

export function toDispatchResult(record: ReminderExecutionRecordResult): ReminderExecutionResult {
  return record.execution.status === "failed"
    ? { execution: record.execution, outcome: "failed" }
    : record;
}

// A revived row needs a fresh job id: the retained terminal job still holds the old one.
export async function enqueueRecorded(
  ctx: EnqueueContext,
  { execution, outcome }: ReminderExecutionRecordResult,
  message: { readonly recipientEmail: string; readonly payload: ReminderQueuePayload },
): Promise<ReminderExecutionResult> {
  const jobId = outcome === "revived" ? `${execution.id}:revive:${crypto.randomUUID()}` : undefined;
  const enqueued = await enqueueOrMarkFailed(ctx, execution, { ...message, jobId });
  return toDispatchResult({ execution: enqueued, outcome });
}

// Reaper: replace a retained terminal job before re-adding the same execution
// id. A late original remains harmless because the processor CAS-claims once.
export async function reEnqueueStuck(
  ctx: EnqueueContext,
  execution: AdminReminderExecution,
  payload: ReminderQueuePayload,
): Promise<void> {
  await addJob(ctx, buildQueuePayload(execution, execution.recipientEmail, payload), {
    jobId: execution.id,
    options: { replaceTerminal: true },
  });
  ctx.logger.info("reaper re-enqueued stuck execution", {
    executionId: execution.id,
  });
}
