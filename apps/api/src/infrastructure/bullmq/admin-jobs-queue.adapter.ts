import {
  EMAIL_REMINDER_QUEUE_NAME,
  failedJobSchema,
  PDF_EXPORT_QUEUE_NAME,
  type QueueName,
} from "@weeklyreport/shared";
import type { Job, Queue } from "bullmq";

import type {
  AdminJobHandle,
  AdminJobsQueue,
  AdminPdfExportIdentity,
} from "../../modules/admin/index.js";
import { redactEmailAddresses, redactStack } from "../email/redact-email-addresses.js";
import {
  BullmqTerminalJobRemoval,
  type ObservedTerminalJob,
} from "./terminal-job-removal/terminal-job-removal.js";

type AdminQueueJob = Pick<
  Job,
  | "id"
  | "name"
  | "failedReason"
  | "stacktrace"
  | "attemptsMade"
  | "timestamp"
  | "data"
  | "retry"
  | "getState"
>;

// Reads the reminder-execution id out of the raw job payload; the port needs
// it to prune stale jobs whose execution row was already deleted.
function getReminderExecutionId(data: unknown): string | null {
  if (
    data &&
    typeof data === "object" &&
    "executionId" in data &&
    typeof data.executionId === "string" &&
    data.executionId.trim().length > 0
  ) {
    return data.executionId;
  }

  return null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

// Reads the non-credential identity a pdf-export job payload claims. A
// missing or malformed identity fails closed: the generation-bound retry
// cannot bind the queue job to a durable export row without all four fields,
// and the retained queue id must be exactly `${jobId}-g${generation}` — a
// legacy bare id or a generation skew is rejected the same way.
function getPdfExportIdentity(queueJobId: string, data: unknown): AdminPdfExportIdentity | null {
  if (data === null || typeof data !== "object") return null;
  const payload = data as {
    jobId?: unknown;
    reportId?: unknown;
    requestedBy?: unknown;
    generation?: unknown;
  };
  const { jobId, reportId, requestedBy, generation } = payload;
  if (
    !isNonEmptyString(jobId) ||
    !isNonEmptyString(reportId) ||
    !isNonEmptyString(requestedBy) ||
    !isPositiveInteger(generation)
  ) {
    return null;
  }
  if (queueJobId !== `${jobId}-g${generation}`) {
    return null;
  }
  return { jobId, reportId, requestedBy, generation };
}

function getDomainReference(
  queue: QueueName,
  job: AdminQueueJob,
): AdminJobHandle["domainReference"] {
  if (queue === EMAIL_REMINDER_QUEUE_NAME) {
    return {
      queue,
      reminderExecutionId: getReminderExecutionId(job.data),
    };
  }
  if (queue === PDF_EXPORT_QUEUE_NAME) {
    return {
      queue,
      pdfExportIdentity: getPdfExportIdentity(job.id ?? "", job.data),
    };
  }
  return { queue };
}

function getFailedJob(queue: QueueName, job: AdminQueueJob): AdminJobHandle["failedJob"] {
  const failedJob = failedJobSchema.parse({
    id: job.id,
    name: job.name,
    failedReason: job.failedReason,
    stacktrace: job.stacktrace,
    attemptsMade: job.attemptsMade,
    timestamp: job.timestamp,
  });
  if (queue !== EMAIL_REMINDER_QUEUE_NAME) return failedJob;
  // Jobs that failed before the worker cleaned its errors still quote recipients.
  return {
    ...failedJob,
    failedReason: redactEmailAddresses(failedJob.failedReason),
    stacktrace: failedJob.stacktrace.map(redactStack),
  };
}

export function createAdminJobHandle(
  queue: QueueName,
  job: AdminQueueJob,
  removeIfTerminal: ObservedTerminalJob["removeIfTerminal"],
): AdminJobHandle {
  return {
    failedJob: getFailedJob(queue, job),
    domainReference: getDomainReference(queue, job),
    getState: () => job.getState(),
    retry: () => job.retry(),
    removeIfTerminal,
  };
}

export class AdminBullmqJobsQueue implements AdminJobsQueue {
  private readonly terminalJobs: BullmqTerminalJobRemoval;

  constructor(
    private readonly name: QueueName,
    private readonly queue: Queue,
  ) {
    this.terminalJobs = new BullmqTerminalJobRemoval(queue);
  }

  readonly getFailed = async (start: number, end: number): Promise<readonly AdminJobHandle[]> => {
    return (await this.queue.getFailed(start, end)).map((job) =>
      createAdminJobHandle(this.name, job, this.terminalJobs.capture(job).removeIfTerminal),
    );
  };

  readonly getFailedCount = (): Promise<number> => this.queue.getFailedCount();

  readonly getJob = async (id: string): Promise<AdminJobHandle | undefined> => {
    const job = await this.queue.getJob(id);
    return job
      ? createAdminJobHandle(this.name, job, this.terminalJobs.capture(job).removeIfTerminal)
      : undefined;
  };
}
