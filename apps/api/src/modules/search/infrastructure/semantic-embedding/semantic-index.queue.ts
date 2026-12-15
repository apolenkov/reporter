import { createHash } from "node:crypto";

import { z } from "zod";

import type { JobEnqueuer } from "../../../../infrastructure/bullmq/email-reminder/job-enqueuer.js";
import {
  SEMANTIC_INDEX_JOB_NAME,
  SEMANTIC_INDEX_JOB_OPTS,
  SEMANTIC_INDEX_QUEUE_NAME,
} from "../../../../infrastructure/bullmq/pdf-export/semantic-index-queue-contract.js";
import type { JobTraceContext } from "../../../../infrastructure/bullmq/terminal-job-removal/worker-observability.js";
import type { SemanticIndexEnqueuer } from "../../application/report-assistant-2/semantic-index.enqueuer.js";
import type { SemanticIndexRuntimeContext } from "../../application/report-assistant-2/semantic-index.enqueuer.js";
import type { SemanticIndexLocator } from "../../application/report-assistant-2/semantic-index.source-loader.js";

export type { SemanticIndexLocator } from "../../application/report-assistant-2/semantic-index.source-loader.js";

export { SEMANTIC_INDEX_JOB_NAME, SEMANTIC_INDEX_JOB_OPTS, SEMANTIC_INDEX_QUEUE_NAME };

export type SemanticIndexJobData = SemanticIndexLocator &
  JobTraceContext &
  Readonly<{
    configurationRevisionId: string;
    scope: SemanticIndexRuntimeContext["scope"];
  }>;

// Redis payloads are untrusted delivery data: the processor parses before use.
const nonEmpty = z.string().min(1);
export const semanticIndexJobDataSchema = z.object({
  source: z.enum(["live", "snapshot"]),
  reportId: nonEmpty,
  sectionId: nonEmpty,
  occurrenceId: nonEmpty,
  recordKind: z.enum(["item", "risk", "decision", "activity_status"]),
  recordId: nonEmpty,
  expectedContentHash: nonEmpty,
  configurationRevisionId: nonEmpty,
  scope: z.object({
    provider: nonEmpty,
    // refine, not trim(): the value must stay byte-identical to the enqueued one.
    embeddingScopeIdentity: z.string().refine((v) => v.trim().length > 0),
    model: nonEmpty,
    inputVersion: nonEmpty,
    dimensions: z.number().int().positive(),
  }),
  traceparent: z.string().optional(),
  tracestate: z.string().optional(),
  correlationId: z.string().optional(),
});

const SEMANTIC_INDEX_JOB_ID_VERSION = "v1";

export const semanticIndexJobId = (
  locator: SemanticIndexLocator,
  context: SemanticIndexRuntimeContext,
): string => {
  const identity = JSON.stringify([
    SEMANTIC_INDEX_QUEUE_NAME,
    SEMANTIC_INDEX_JOB_ID_VERSION,
    context.configurationRevisionId,
    context.scope.embeddingScopeIdentity,
    context.scope.provider,
    context.scope.model,
    context.scope.inputVersion,
    context.scope.dimensions,
    locator.source,
    locator.reportId,
    locator.sectionId,
    locator.occurrenceId,
    locator.recordKind,
    locator.recordId,
    locator.expectedContentHash,
  ]);
  const digest = createHash("sha256").update(identity).digest("hex");
  return `semantic-index-${digest}`;
};

export class SemanticIndexBullmqEnqueuer implements SemanticIndexEnqueuer {
  constructor(private readonly queue: JobEnqueuer) {}

  async enqueue(input: SemanticIndexLocator, context: SemanticIndexRuntimeContext): Promise<void> {
    if (context.scope.embeddingScopeIdentity.trim().length === 0) {
      throw new Error("Semantic index scope identity is required");
    }
    const data = { ...input, ...context };
    const jobId = semanticIndexJobId(input, context);
    // BullMQ silently ignores an add whose jobId already exists, so a terminal
    // (failed/completed) job would permanently block re-indexing this content.
    // Remove the terminal job first, mirroring the reminders replacement path.
    const existing = await this.queue.getJob?.(jobId);
    const state = await existing?.getState();
    if (existing && (state === "failed" || state === "completed")) {
      try {
        await existing.remove();
      } catch (error) {
        // Another enqueue may have replaced this id before a worker locks it.
        if ((await existing.getState()) === "active") return;
        throw error;
      }
    }
    await this.queue.add(SEMANTIC_INDEX_JOB_NAME, data, {
      attempts: SEMANTIC_INDEX_JOB_OPTS.attempts,
      backoff: SEMANTIC_INDEX_JOB_OPTS.backoff,
      jobId,
    });
  }
}
