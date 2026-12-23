import { AI_PROVIDER_TEST_QUEUE_NAME } from "@weeklyreport/shared";
import { z } from "zod";

import type { JobEnqueuer } from "../../../infrastructure/bullmq/email-reminder/job-enqueuer.js";
import { removeTerminalJob } from "../../../infrastructure/bullmq/terminal-job-removal/remove-terminal-job.js";

export { AI_PROVIDER_TEST_QUEUE_NAME };
export const AI_PROVIDER_TEST_ENQUEUER = "AI_PROVIDER_TEST_ENQUEUER" as const;
export const AI_PROVIDER_TEST_SUITE_VERSION = "provider-test-v8";

export type AiProviderTestJobData = Readonly<{
  traceId: string;
  correlationId?: string;
  traceparent?: string;
  tracestate?: string;
  executionId: string;
}>;

// Redis payloads are untrusted delivery data: the processor parses before use.
export const aiProviderTestJobDataSchema = z.object({
  executionId: z.string().min(1),
});

export type AiProviderTestEnqueuer = Readonly<{
  enqueue(job: AiProviderTestJobData): Promise<void>;
}>;

export class AiProviderTestBullmqEnqueuer implements AiProviderTestEnqueuer {
  private readonly queue: JobEnqueuer;

  constructor(queue: JobEnqueuer) {
    this.queue = queue;
  }

  async enqueue(job: AiProviderTestJobData): Promise<void> {
    // BullMQ silently ignores an add whose jobId is still retained, so a job
    // that failed before claiming its execution would swallow every later
    // re-dispatch of that still-queued row. Remove the terminal job first,
    // mirroring the semantic-index and reminders replacement paths.
    const existing = await this.queue.getJob?.(job.executionId);
    const state = await existing?.getState();
    if (existing && (state === "failed" || state === "completed")) {
      const removed = await removeTerminalJob(existing);
      if (!removed) return;
    }
    await this.queue.add("execute", job, {
      jobId: job.executionId,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    });
  }
}
