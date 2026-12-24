import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import { type Job } from "bullmq";

import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import { type AppLogger } from "../../../lib/logger/logger.js";
import type { AiProviderTestJobData } from "./ai-provider-test.queue.js";

export type ExecutionOutcome = "passed" | "incompatible" | "configuration_error" | "inconclusive";

export type ExecutionState = "queued" | "running" | "completed";

export type PersistedCheck = Readonly<{
  code: string;
  outcome: "passed" | "incompatible" | "inconclusive";
  passedCount: number;
  failedCount: number;
}>;

export type Completion = Readonly<{
  outcome: ExecutionOutcome;
  failureCode: string | null;
  checks: readonly PersistedCheck[];
}>;

export interface ProcessorTestSeam {
  processJob(job: Job<AiProviderTestJobData>): Promise<void>;
  onJobFailed(job: Job<AiProviderTestJobData> | undefined, error: Error): unknown;
}

export const STUB_ENV = {
  REDIS_HOST: "localhost",
  REDIS_PORT: 6379,
  REDIS_DB: 15,
} as EnvConfig;

export const jobData: AiProviderTestJobData = {
  executionId: "execution-1",
  traceId: "trace-1",
};

export const createJob = (): Job<AiProviderTestJobData> =>
  ({
    data: jobData,
    attemptsStarted: 1,
  }) as unknown as Job<AiProviderTestJobData>;

const testResult = {
  status: "passed" as const,
  generation: {
    status: "passed" as const,
    capabilities: [
      { capability: "authentication" as const, status: "passed" as const },
      {
        capability: "structured_answer" as const,
        status: "passed" as const,
      },
    ],
  },
  embeddings: {
    status: "passed" as const,
    capabilities: [
      {
        capability: "batch_embeddings" as const,
        status: "passed" as const,
      },
    ],
  },
  testedAt: null,
};

export const executedTest = (result = testResult): AiProviderConfigurationRead =>
  ({ testResult: result }) as AiProviderConfigurationRead;

export type LogRecord = Readonly<{
  level: "debug" | "info" | "warn" | "error";
  message: string;
  context: Record<string, unknown> | undefined;
}>;

export const createRecordingLogger = (): {
  logger: AppLogger;
  entries: LogRecord[];
} => {
  const entries: LogRecord[] = [];
  const logger: AppLogger = {
    debug: (message, context) => {
      entries.push({ level: "debug", message, context });
    },
    info: (message, context) => {
      entries.push({ level: "info", message, context });
    },
    warn: (message, context) => {
      entries.push({ level: "warn", message, context });
    },
    error: (message, context) => {
      entries.push({ level: "error", message, context });
    },
    child: () => logger,
  };
  return { logger, entries };
};

const FAILED_JOB_ATTEMPTS = 3;

// A failed-event job mirrors production delivery: the queue sets the BullMQ
// job id to the execution id, attemptsStarted tracks every activation
// (including stalled recoveries) and attemptsMade only finished attempts.
export const createFailedJob = (
  overrides: Readonly<{
    attemptsStarted?: number;
    attemptsMade?: number;
    opts?: Readonly<{ attempts?: number }>;
    id?: string;
    data?: AiProviderTestJobData;
  }> = {},
): Job<AiProviderTestJobData> =>
  ({
    id: overrides.id ?? overrides.data?.executionId ?? jobData.executionId,
    data: overrides.data ?? jobData,
    attemptsStarted: overrides.attemptsStarted ?? FAILED_JOB_ATTEMPTS,
    attemptsMade: overrides.attemptsMade ?? FAILED_JOB_ATTEMPTS,
    opts: overrides.opts ?? { attempts: FAILED_JOB_ATTEMPTS },
  }) as unknown as Job<AiProviderTestJobData>;

// Lets a fire-and-forget failure hook settle before asserting zero writes.
export const flushAsync = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });
