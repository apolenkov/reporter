import { PDF_EXPORT_QUEUE_NAME } from "@weeklyreport/shared";
import { type Job } from "bullmq";

import {
  assertE2eRuntimeDestructiveTarget,
  assertRedisDbMatchesDatabase,
} from "../../../../../../prisma/guards/destructive-guard.js";
import type { EnvConfig } from "../../../infrastructure/config/env.schema";
import { requireEnv } from "../../../lib/dev-auth-fence/env";
import type { AdminPdfExportRetryOutcome } from "../admin-jobs/admin-jobs.port.js";

// Real Postgres + BullMQ proof for the generation-bound pdf-export retry: the
// durable row lock, the generation advance, and the fresh generation-scoped
// enqueue all run against the actual adapters. The Worker only returns or
// throws metadata — rendering, browsers and providers are out of scope for
// state verification. Stale-worker reconciliation races are covered by the
// pdf-export module's own integration suite.
export const QUEUE_NAME = PDF_EXPORT_QUEUE_NAME;

export const SCRIPT_NAME = "jobs.pdf-retry.integration";

export const FIRST_ATTEMPT_ERROR = "attempt-A failed";

export const SECOND_ATTEMPT_ERROR = "attempt-B exploded";

export const RETRY_CHECKSUM = "sha256:retry-second-attempt";

export const WAIT_TIMEOUT_MS = 10_000;

export const PDF_EXPORT_ENV = {
  PDF_BASE_URL: "http://localhost:3000",
  PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
};

// getBullMQOptions reads REDIS_HOST, REDIS_PORT and REDIS_DB; a partial stub
// from the live test env avoids validateEnv() (which parses the full schema
// and process.exit(1)s under the minimal integration env).
export const REDIS_ENV = {
  REDIS_DB: Number(requireEnv(process.env, "REDIS_DB")),
  REDIS_HOST: requireEnv(process.env, "REDIS_HOST"),
  REDIS_PORT: Number(requireEnv(process.env, "REDIS_PORT")),
} as unknown as EnvConfig;

export function assertSafeRedisMutation(): void {
  const databaseUrl = requireEnv(process.env, "E2E_DATABASE_URL");
  assertE2eRuntimeDestructiveTarget(SCRIPT_NAME, databaseUrl, process.env);
  assertRedisDbMatchesDatabase(SCRIPT_NAME, databaseUrl, REDIS_ENV.REDIS_DB);
}

export type PdfJob = Job<unknown, unknown>;

export type RetrySeam = (input: {
  jobId: string;
  expectedGeneration: number;
}) => Promise<AdminPdfExportRetryOutcome>;

export const queueJobId = (jobId: string, generation: number): string => `${jobId}-g${generation}`;

// Two-sided handoff primitive: the held party calls signal() when it reaches
// the barrier, then awaits `gate`, which only an explicit release() opens —
// a timeout must fail the test, never silently let the held party through.
// Entry is observed by polling isEntered() inside a bounded vi.waitFor, so an
// absent signal rejects instead of hanging the test.
export function barrier(): {
  isEntered: () => boolean;
  gate: Promise<void>;
  signal: () => void;
  release: () => void;
} {
  let entered = false;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    isEntered: () => entered,
    gate,
    signal: () => {
      entered = true;
    },
    release,
  };
}
