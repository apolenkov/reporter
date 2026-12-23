import { setTimeout as delay } from "node:timers/promises";

import type { INestApplication } from "@nestjs/common";

import type { AppLogger } from "../lib/logger/logger.js";
import type { ShutdownCoordinator } from "./lead-workspace-provisioner/shutdown-coordinator.js";

export interface ApiShutdownDependencies {
  readonly app: Pick<INestApplication, "close">;
  readonly logger: AppLogger;
  readonly shutdownRateLimitStore: () => Promise<void>;
  readonly shutdownOtel: () => Promise<void>;
  readonly shutdownSentry: (timeoutMs: number) => Promise<void>;
}

// Per-step deadlines sum to 12.5 s, inside the Helm API pod's 20 s
// terminationGracePeriodSeconds; raise that grace period before raising these.
export const CLOSE_TIMEOUT_MS = 3000;
const LOG_FLUSH_TIMEOUT_MS = 1500;
const OTEL_SHUTDOWN_TIMEOUT_MS = 2000;
const SENTRY_FLUSH_TIMEOUT_MS = 1500;

const withDeadline = async (
  label: string,
  timeoutMs: number,
  operation: Promise<unknown>,
): Promise<void> => {
  const cancellation = new AbortController();
  const timeout = delay(timeoutMs, undefined, {
    signal: cancellation.signal,
    ref: true,
  }).then(() => {
    throw new Error(`API shutdown ${label} exceeded its deadline`);
  });
  try {
    await Promise.race([operation, timeout]);
  } finally {
    cancellation.abort();
  }
};

interface DrainStep {
  readonly label: string;
  readonly timeoutMs: number;
  readonly operation: () => Promise<unknown>;
}

const attempt = async (
  failures: readonly unknown[],
  { label, timeoutMs, operation }: DrainStep,
): Promise<readonly unknown[]> => {
  try {
    await withDeadline(label, timeoutMs, operation());
    return failures;
  } catch (error: unknown) {
    return [...failures, error];
  }
};

const closeServingResources = async (
  dependencies: ApiShutdownDependencies,
): Promise<readonly unknown[]> => {
  const closeFailures = await attempt([], {
    label: "app close",
    timeoutMs: CLOSE_TIMEOUT_MS,
    operation: () => dependencies.app.close(),
  });
  return attempt(closeFailures, {
    label: "rate-limit Redis shutdown",
    timeoutMs: CLOSE_TIMEOUT_MS,
    operation: dependencies.shutdownRateLimitStore,
  });
};

const flushLogs = async (
  failures: readonly unknown[],
  logger: AppLogger,
): Promise<readonly unknown[]> => {
  const barrierFailures = await attempt(failures, {
    label: "log barrier",
    timeoutMs: LOG_FLUSH_TIMEOUT_MS,
    operation: () =>
      Promise.resolve().then(() => {
        logger.info("API shutdown log barrier reached");
      }),
  });
  return attempt(barrierFailures, {
    label: "file log flush",
    timeoutMs: LOG_FLUSH_TIMEOUT_MS,
    operation: () => logger.flush?.() ?? Promise.resolve(),
  });
};

const closeTelemetry = async (
  failures: readonly unknown[],
  dependencies: ApiShutdownDependencies,
): Promise<readonly unknown[]> => {
  const otelFailures = await attempt(failures, {
    label: "OTel shutdown",
    timeoutMs: OTEL_SHUTDOWN_TIMEOUT_MS,
    operation: dependencies.shutdownOtel,
  });
  return attempt(otelFailures, {
    label: "Sentry close",
    timeoutMs: SENTRY_FLUSH_TIMEOUT_MS,
    operation: () => dependencies.shutdownSentry(SENTRY_FLUSH_TIMEOUT_MS),
  });
};

export const shutdownApi = async (dependencies: ApiShutdownDependencies): Promise<void> => {
  const servingFailures = await closeServingResources(dependencies);
  const logFailures = await flushLogs(servingFailures, dependencies.logger);
  const failures = await closeTelemetry(logFailures, dependencies);
  if (failures.length > 0)
    throw new AggregateError(failures, "API shutdown telemetry drain failed");
};

export const registerApiShutdown = (coordinator: ShutdownCoordinator): void => {
  const shutdown = (): void => {
    coordinator.request("signal");
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
};
