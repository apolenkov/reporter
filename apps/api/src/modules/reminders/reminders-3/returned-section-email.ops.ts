import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import { NO_CORRELATION_ID } from "../../../lib/actor-sentinels.js";
import { errorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import type { OrganizationService } from "../../organization/index.js";
import { ReminderDomainError } from "../reminders/reminders.errors.js";
import type { RemindersEnqueuer, RemindersTelemetry } from "../reminders/reminders.ports.js";
import { buildReturnedSectionEmailDedupeKey } from "../reminders-dedupe-key.js";
import {
  buildPersistedReturnedSectionPayload,
  buildReminderQueueJobData,
  type ReminderQueueJobData,
} from "../reminders-editable-report/reminders-queue-payload.js";
import type {
  RemindersRepository,
  ReturnedSectionEmailCandidate,
  ReturnedSectionEmailContext,
  ReturnedSectionEmailPayload,
  ReturnedSectionEmailRecord,
  ReturnedSectionEmailRecordResult,
  ReturnedSectionEmailRequest,
} from "./reminders.types.js";
import { buildLeadReportUrl } from "./reminders-links.js";

export interface ReturnedSectionEmailOperationDeps {
  readonly repository: RemindersRepository;
  readonly emailQueue: RemindersEnqueuer | null;
  readonly telemetry: RemindersTelemetry;
  readonly logger: AppLogger;
  readonly organizationService?: OrganizationService | undefined;
  readonly env?: Pick<EnvConfig, "APP_BASE_URL"> | undefined;
}

function recipientAllowed(context: ReturnedSectionEmailContext, reviewerId: string): boolean {
  return (
    context.settingsEnabled &&
    context.sectionStatus !== "submitted" &&
    context.lead.id !== reviewerId &&
    context.lead.isActive &&
    !context.lead.notificationOptOut &&
    context.lead.email.trim().length > 0
  );
}

async function buildPayload(
  deps: ReturnedSectionEmailOperationDeps,
  context: ReturnedSectionEmailContext,
  input: ReturnedSectionEmailRequest,
): Promise<ReturnedSectionEmailPayload> {
  if (!deps.organizationService || !deps.env) {
    throw new ReminderDomainError(
      "Returned-section email requires live organization and base URL context.",
    );
  }
  const organization = await deps.organizationService.getPublic();
  return {
    kind: "returnedSection",
    leadName: context.lead.name,
    reviewerName: context.reviewerName,
    reportPeriod: context.reportPeriod,
    reason: input.reason,
    sectionUrl: buildLeadReportUrl(deps.env.APP_BASE_URL, context.reportId),
    organization,
  };
}

async function enqueueWrittenRow(
  deps: ReturnedSectionEmailOperationDeps,
  { record, outcome }: ReturnedSectionEmailRecordResult,
): Promise<void> {
  if (!deps.emailQueue) return;
  try {
    await deps.emailQueue.enqueue(
      record.id,
      buildReminderQueueJobData(record.id, record.recipientEmail, record.queuePayload),
      {
        // The failed job of a revived letter still holds the id.
        ...(outcome === "revived" ? { replaceTerminal: true } : {}),
        context: deps.telemetry.captureJobContext(),
      },
    );
    deps.logger.info("enqueued returned section email", { executionId: record.id });
  } catch (error: unknown) {
    // Leave the pending row for the shared reaper; the verdict is already fixed.
    deps.logger.error("failed to enqueue returned section email job", {
      executionId: record.id,
      error: errorMessage(error),
    });
  }
}

async function recordSentLetterAction(
  deps: ReturnedSectionEmailOperationDeps,
  executionId: string,
): Promise<void> {
  try {
    await deps.repository.recordReturnedSectionEmailAction(
      executionId,
      // Inside the worker this reads back the correlation id of the request
      // that enqueued the letter; without a trace context, the shared sentinel.
      deps.telemetry.captureJobContext().correlationId ?? NO_CORRELATION_ID,
    );
  } catch (error: unknown) {
    // The letter is delivered; a lost audit row must not fail the job.
    deps.logger.warn("failed to record returned section email action", {
      executionId,
      error: errorMessage(error),
    });
  }
}

function buildCandidate(
  context: ReturnedSectionEmailContext,
  input: ReturnedSectionEmailRequest,
): ReturnedSectionEmailCandidate {
  return {
    id: crypto.randomUUID(),
    reportSectionId: input.reportSectionId,
    reviewerId: input.reviewerId,
    sectionVersion: input.sectionVersion,
    recipientEmail: context.lead.email.trim(),
    dedupeKey: buildReturnedSectionEmailDedupeKey(input),
  };
}

async function requestReturnedSectionEmailOperation(
  deps: ReturnedSectionEmailOperationDeps,
  input: ReturnedSectionEmailRequest,
): Promise<void> {
  const context = await deps.repository.getReturnedSectionEmailContext(input);
  if (!context || !recipientAllowed(context, input.reviewerId)) return;
  const payload = buildPersistedReturnedSectionPayload(
    await buildPayload(deps, context, input),
    context.reviewerRole,
  );
  const candidate = buildCandidate(context, input);
  const written = await deps.repository.insertReturnedSectionEmailOnConflict(candidate, payload);
  const { record, outcome } = written;
  if (outcome === "deduplicated") {
    deps.logger.debug("deduplicated returned section email", { executionId: record.id });
    return;
  }
  deps.logger.info(`${outcome} returned section email`, {
    executionId: record.id,
    reportSectionId: input.reportSectionId,
  });
  // The success journal entry waits for the actual send in
  // `markReturnedSectionEmailSentOperation`; a queued letter proved nothing yet.
  // Not awaited: the reviewer's answer waits for this operation, and an
  // unreachable Redis holds `add`. The written row is the reaper's to retry.
  void enqueueWrittenRow(deps, written);
}

async function claimReturnedSectionEmailOperation(
  repository: RemindersRepository,
  executionId: string,
): Promise<ReminderQueueJobData | null> {
  const claimed = await repository.claimReturnedSectionEmailForSending(executionId);
  return claimed
    ? buildReminderQueueJobData(executionId, claimed.recipientEmail, claimed.queuePayload)
    : null;
}

async function markReturnedSectionEmailSentOperation(
  deps: ReturnedSectionEmailOperationDeps,
  executionId: string,
): Promise<void> {
  const sent = await deps.repository.markReturnedSectionEmailSent(executionId, new Date());
  if (!sent) {
    throw new ReminderDomainError(
      `Returned section email ${executionId} is not claimed for sending.`,
    );
  }
  // Success is journalled by the CAS that delivered the letter, never at enqueue.
  await recordSentLetterAction(deps, executionId);
}

async function reEnqueueStuckReturnedSectionEmailOperation(
  deps: ReturnedSectionEmailOperationDeps,
  record: ReturnedSectionEmailRecord,
): Promise<void> {
  if (!deps.emailQueue) return;
  await deps.emailQueue.enqueue(
    record.id,
    buildReminderQueueJobData(record.id, record.recipientEmail, record.queuePayload),
    { replaceTerminal: true, context: deps.telemetry.captureJobContext() },
  );
  deps.logger.info("reaper re-enqueued stuck returned section email", {
    executionId: record.id,
  });
}

async function reconcileStuckSendingReturnedSectionEmailsOperation(
  deps: ReturnedSectionEmailOperationDeps,
  olderThan: Date,
): Promise<number> {
  const reconciled = await deps.repository.markStuckSendingReturnedSectionUncertain(olderThan);
  if (reconciled > 0) {
    deps.telemetry.recordUncertainDelivery(reconciled);
    deps.logger.warn("terminalized returned section emails with unknown delivery outcome", {
      reconciled,
    });
  }
  return reconciled;
}

/** The returned-section letter half of `RemindersService`, kept beside its operations. */
export abstract class ReturnedSectionEmails {
  protected abstract returnedSectionDeps(): ReturnedSectionEmailOperationDeps;

  async requestReturnedSectionEmail(input: ReturnedSectionEmailRequest): Promise<void> {
    await requestReturnedSectionEmailOperation(this.returnedSectionDeps(), input);
  }

  async claimReturnedSectionEmailForSending(
    executionId: string,
  ): Promise<ReminderQueueJobData | null> {
    return claimReturnedSectionEmailOperation(this.returnedSectionDeps().repository, executionId);
  }

  async markReturnedSectionEmailSent(executionId: string): Promise<void> {
    await markReturnedSectionEmailSentOperation(this.returnedSectionDeps(), executionId);
  }

  async markReturnedSectionEmailFailed(executionId: string, message: string): Promise<void> {
    await this.returnedSectionDeps().repository.markReturnedSectionEmailFailed(
      executionId,
      message,
    );
  }

  async releaseReturnedSectionEmailClaim(executionId: string): Promise<void> {
    await this.returnedSectionDeps().repository.releaseReturnedSectionEmailClaim(executionId);
  }

  async reEnqueueStuckReturnedSectionEmail(record: ReturnedSectionEmailRecord): Promise<void> {
    await reEnqueueStuckReturnedSectionEmailOperation(this.returnedSectionDeps(), record);
  }

  async reconcileStuckSendingReturnedSectionEmails(olderThan: Date): Promise<number> {
    return reconcileStuckSendingReturnedSectionEmailsOperation(
      this.returnedSectionDeps(),
      olderThan,
    );
  }
}
