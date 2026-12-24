import { Inject, Injectable } from "@nestjs/common";
import { DEFAULT_LOCALE, EMAIL_REMINDER_QUEUE_NAME } from "@weeklyreport/shared";
import { type Job, type WorkerOptions } from "bullmq";
import { ClsService } from "nestjs-cls";

import { APP_LOGGER } from "../../../lib/audit-logger.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { SnapshotAdminService } from "../../../modules/admin/index.js";
import { renderEmail } from "../../../modules/email/index.js";
import type { ReminderQueueJobEnvelope } from "../../../modules/reminders/index.js";
import { parseReminderQueueJobData, RemindersService } from "../../../modules/reminders/index.js";
import { ENV_CONFIG } from "../../config/config.module.js";
import type { EnvConfig } from "../../config/env.schema";
import { EMAIL_PORT, type EmailPort } from "../../email/email.service";
import { redactEmailAddresses, redactError } from "../../email/redact-email-addresses.js";
import { RawBullMqProcessor } from "../pdf-export/raw-bullmq-processor.js";
import { WorkerLivenessRegistry } from "../terminal-job-removal/worker-liveness.registry.js";
import {
  describeJobFailureTrace,
  jobDataStringField,
} from "../terminal-job-removal/worker-observability.js";
export type EmailReminderJobData = ReminderQueueJobEnvelope;

// Picks the renderer's fields out of the validated queue envelope.
function emailInput(data: EmailReminderJobData): Parameters<typeof renderEmail>[0] {
  if (data.kind === "deadline") {
    const { leadName, reportPeriod, deadlineIso, sectionUrl, organization } = data;
    return {
      kind: "deadline",
      props: { leadName, reportPeriod, deadlineIso, sectionUrl, organization },
    };
  }
  if (data.kind === "returnedSection") {
    const { leadName, reviewerName, reportPeriod, reason, sectionUrl, organization } = data;
    return {
      kind: "returnedSection",
      props: { leadName, reviewerName, reportPeriod, reason, sectionUrl, organization },
    };
  }
  const { headName, reportPeriod, dashboardUrl, lateLeads, organization } = data;
  return {
    kind: "escalation",
    props: { headName, reportPeriod, dashboardUrl, lateLeads, organization },
  };
}

// BullMQ discovers this worker through Nest injection, not a direct call.
@Injectable()
export class EmailReminderProcessor extends RawBullMqProcessor<EmailReminderJobData> {
  protected readonly queueName = EMAIL_REMINDER_QUEUE_NAME;
  protected readonly spanName = "email-reminder.process";

  constructor(
    @Inject(RemindersService)
    private readonly remindersService: RemindersService,
    @Inject(EMAIL_PORT) private readonly emailService: EmailPort,
    @Inject(ENV_CONFIG) env: EnvConfig,
    // Surfaces the AppSettings From-address override. A null setting means
    // "use the SMTP_FROM env default".
    @Inject(SnapshotAdminService)
    private readonly snapshotAdminService: SnapshotAdminService,
    @Inject(APP_LOGGER) logger: AppLogger,
    @Inject(ClsService) cls: ClsService | null,
    @Inject(WorkerLivenessRegistry)
    workerLiveness?: WorkerLivenessRegistry,
  ) {
    super(env, logger.child({ service: "email-reminder-worker" }), cls, workerLiveness);
  }

  // Cap SMTP throughput at 5 emails per rolling 60s window so a burst of
  // late-cycle reminders doesn't throttle the corporate mail relay. Jobs that
  // exhaust their retries land in the queue's failed set (the readable DLQ).
  protected override readonly extraWorkerOptions = (): Partial<WorkerOptions> => ({
    concurrency: 5,
    limiter: { max: 5, duration: 60_000 },
  });

  protected readonly onJobFailed = (
    job: Job<EmailReminderJobData> | undefined,
    error: Error,
  ): void => {
    const { correlationId, logFields, traceparent, traceId } = describeJobFailureTrace(job?.data);
    // job.data is untrusted Redis JSON: a null or primitive payload must not
    // crash the failure hook, so the id comes through the string-field guard.
    const executionId = jobDataStringField(job?.data, "executionId");
    if (traceparent !== undefined && traceId === undefined) {
      // A malformed traceparent means the enqueuer emitted a bad carrier —
      // reject it loudly so the linkage gap is diagnosable, not silent.
      this.logger.warn("email-reminder job failed with malformed traceparent", {
        executionId,
        attempt: job?.attemptsMade,
        traceparent,
        ...(correlationId ? { correlationId } : {}),
      });
    }
    this.logger.error("email-reminder job failed", {
      executionId,
      attempt: job?.attemptsMade,
      ...logFields,
      error: redactEmailAddresses(error.message),
    });
  };

  protected readonly processJob = async (job: Job<EmailReminderJobData>): Promise<void> => {
    // BullMQ is a runtime boundary: validate the complete current envelope
    // before claiming the DB row. A stale kind-less job may fail into the DLQ,
    // but can never consume the claim needed by its current-contract revival.
    const queuedData = parseReminderQueueJobData(job.data);
    const { executionId } = queuedData;

    // Compare-and-set `queued → sending` before any SMTP work: a retry or a
    // duplicate worker that finds the row already claimed loses the transition
    // and acks without sending — the guard against double-delivery.
    const durableData = await this.claimQueuedJob(queuedData);
    if (!durableData) {
      this.logger.info("email-reminder short-circuit: execution not queued", {
        executionId,
      });
      return;
    }

    await this.dispatchClaimed(job, queuedData, durableData);

    // Outside the dispatch try/catch on purpose: if this throws after SMTP, leave the
    // row `sending`. The reaper later records an explicit unknown-delivery
    // terminal failure; automatic ticks never revive it.
    await this.markQueuedJobSent(executionId, queuedData);
  };

  private async dispatchClaimed(
    job: Job<EmailReminderJobData>,
    queuedData: EmailReminderJobData,
    durableData: EmailReminderJobData,
  ): Promise<void> {
    try {
      // Redis only identifies the execution. Recipient and renderer fields are
      // read atomically from the claimed DB row, so retrying an old failed job
      // after manual revival cannot send its stale payload.
      await this.dispatchEmail(durableData);
    } catch (error: unknown) {
      await this.recordDispatchFailure(job, queuedData, error);
    }
  }

  private claimQueuedJob(queuedData: EmailReminderJobData): Promise<EmailReminderJobData | null> {
    return queuedData.kind === "returnedSection"
      ? this.remindersService.claimReturnedSectionEmailForSending(queuedData.executionId)
      : this.remindersService.claimExecutionForSending(queuedData.executionId);
  }

  private async recordDispatchFailure(
    job: Job<EmailReminderJobData>,
    queuedData: EmailReminderJobData,
    error: unknown,
  ): Promise<never> {
    // Dispatch rejected, so the row must not stay `sending`. On the last
    // attempt `failed` is terminal; earlier, release the claim back to the
    // pre-claim status the retry's CAS matches, or the retry cannot send.
    // The queue, the Jobs tab and Sentry all keep what is thrown from here.
    const safeError = redactError(error);
    const maxAttempts = job.opts.attempts ?? 1;
    // This catch runs before BullMQ's moveToFailed increments attemptsMade,
    // so the counter still excludes the attempt that just failed — hence +1.
    if (job.attemptsMade + 1 >= maxAttempts) {
      await this.markQueuedJobFailed(queuedData, safeError.message);
    } else {
      await this.releaseQueuedJobClaim(queuedData);
    }
    throw safeError;
  }

  private async markQueuedJobFailed(
    { kind, executionId }: EmailReminderJobData,
    message: string,
  ): Promise<void> {
    if (kind === "returnedSection") {
      await this.remindersService.markReturnedSectionEmailFailed(executionId, message);
    } else {
      await this.remindersService.markReminderFailed(executionId, message);
    }
  }

  private async releaseQueuedJobClaim({ kind, executionId }: EmailReminderJobData): Promise<void> {
    if (kind === "returnedSection") {
      await this.remindersService.releaseReturnedSectionEmailClaim(executionId);
    } else {
      await this.remindersService.releaseExecutionClaim(executionId);
    }
  }

  private async markQueuedJobSent(
    executionId: string,
    queuedData: EmailReminderJobData,
  ): Promise<void> {
    if (queuedData.kind === "returnedSection") {
      await this.remindersService.markReturnedSectionEmailSent(executionId);
    } else {
      await this.remindersService.markReminderSent(executionId);
    }
  }

  private async dispatchEmail(data: EmailReminderJobData): Promise<void> {
    const { notificationFromEmail, defaultTimezone } =
      await this.snapshotAdminService.getSettings();
    const options = {
      locale: this.env.EMAIL_LOCALE ?? DEFAULT_LOCALE,
      timeZone: defaultTimezone,
    };
    const rendered = await renderEmail(emailInput(data), options);
    await this.emailService.sendMailMultipart(data.recipientEmail, rendered, notificationFromEmail);
  }
}
