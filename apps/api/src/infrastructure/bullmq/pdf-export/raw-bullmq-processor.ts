import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";
import { type Job, Worker, type WorkerOptions } from "bullmq";
import type { ClsService } from "nestjs-cls";

import { errorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import type { EnvConfig } from "../../config/env.schema";
import { BULLMQ_FAILED_HOOK_DRAIN_TIMEOUT_MS, closeBullMqResource } from "../bounded-shutdown.js";
import { getBullMQOptions } from "../bullmq-options";
import type {
  WorkerLivenessRegistration,
  WorkerLivenessRegistry,
} from "../terminal-job-removal/worker-liveness.registry.js";
import {
  type JobTraceContext,
  runInJobTraceContext,
} from "../terminal-job-removal/worker-observability.js";
import type { QueueName } from "./queue-registry";

// Raw `Worker` owns one explicit lifecycle for CLS/Sentry wrapping, liveness,
// and the failure hook. Subclasses supply only queue, span, and handler policy.
class WorkerLifecycle<TData> {
  private worker: Worker<TData> | null = null;

  readonly start = (worker: Worker<TData>): void => {
    if (this.worker) throw new Error("BullMQ worker is already running");
    this.worker = worker;
  };

  readonly close = async (onCloseError: (error: unknown) => void): Promise<void> => {
    const worker = this.worker;
    this.worker = null;
    if (!worker) return;
    // BullMQ close(true) returns the already-pending close() promise, so the
    // fallback cannot interrupt an in-flight job: it runs until it finishes or
    // the process exits, then stalled-job recovery takes it over. A job longer
    // than both deadlines makes this close reject.
    await closeBullMqResource("worker", () => worker.close(), {
      forceClose: () => worker.close(true),
      onLateError: onCloseError,
    });
  };
}

export abstract class RawBullMqProcessor<TData extends JobTraceContext>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly lifecycle = new WorkerLifecycle<TData>();
  private registration: WorkerLivenessRegistration | null = null;
  // worker.close() waits for the job, not for its failed-event continuation.
  private readonly pendingFailedHooks = new Set<Promise<void>>();

  constructor(
    protected readonly env: EnvConfig,
    protected readonly logger: AppLogger,
    protected readonly cls: ClsService | null,
    private readonly workerLiveness?: WorkerLivenessRegistry,
  ) {}

  // QueueName (not string): a subclass typo cannot spin up a worker on a
  // queue the registry does not own.
  protected abstract readonly queueName: QueueName;
  protected abstract readonly spanName: string;
  protected abstract readonly processJob: (job: Job<TData>) => Promise<unknown>;
  protected abstract readonly onJobFailed: (
    job: Job<TData> | undefined,
    error: Error,
  ) => void | Promise<void>;

  protected readonly extraWorkerOptions = (): Partial<WorkerOptions> => ({});

  readonly onModuleInit = (): void => {
    const worker = new Worker<TData>(this.queueName, this.runJob, {
      ...getBullMQOptions(this.env),
      ...this.extraWorkerOptions(),
    });

    worker.on("failed", this.trackFailedHook);
    this.lifecycle.start(worker);
    this.trackLiveness(worker);
  };

  private readonly runJob = (job: Job<TData>): Promise<unknown> =>
    runInJobTraceContext(job.data, { spanName: this.spanName, cls: this.cls }, async () => {
      try {
        return await this.processJob(job);
      } catch (error) {
        Sentry.captureException(error);
        throw error;
      }
    });

  private readonly trackFailedHook = (job: Job<TData> | undefined, error: Error): void => {
    const hook = runInJobTraceContext(
      job?.data,
      { spanName: `${this.spanName}.failed`, cls: this.cls },
      async () => {
        try {
          await this.onJobFailed(job, error);
        } catch (failureHandlerError) {
          Sentry.captureException(failureHandlerError);
        }
      },
    );
    this.pendingFailedHooks.add(hook);
    void hook.finally(() => this.pendingFailedHooks.delete(hook));
  };

  private readonly trackLiveness = (worker: Worker<TData>): void => {
    const registration = this.workerLiveness?.register(this.queueName, worker);
    this.registration = registration ?? null;
    const recoverWhenReady = (): void => {
      registration?.markUnready();
      void worker
        .waitUntilReady()
        .then(() => registration?.markReady())
        .catch(() => undefined);
    };
    worker.on("ready", () => registration?.markReady());
    worker.on("error", (error) => {
      recoverWhenReady();
      this.logger.error("BullMQ worker connection error", {
        queueName: this.queueName,
        message: error.message,
      });
    });
    worker.on("paused", () => registration?.markPaused());
    worker.on("resumed", recoverWhenReady);
    worker.on("closing", () => registration?.markStopped());
    worker.on("closed", () => registration?.markStopped());
  };

  readonly onModuleDestroy = async (): Promise<void> => {
    this.registration?.markStopped();
    this.registration = null;
    await this.lifecycle.close((error) => {
      this.logger.error("BullMQ worker close failed", {
        queueName: this.queueName,
        error: errorMessage(error),
      });
    });
    await this.drainFailedHooks();
  };

  private readonly drainFailedHooks = async (): Promise<void> => {
    if (this.pendingFailedHooks.size === 0) return;
    const timeout = Promise.withResolvers<"timeout">();
    const timer = setTimeout(() => {
      timeout.resolve("timeout");
    }, BULLMQ_FAILED_HOOK_DRAIN_TIMEOUT_MS);
    timer.unref();
    const drained = Promise.allSettled(this.pendingFailedHooks);
    try {
      if ((await Promise.race([drained, timeout.promise])) === "timeout") {
        this.logger.error("BullMQ failed-event hook did not settle before shutdown", {
          queueName: this.queueName,
          pending: this.pendingFailedHooks.size,
        });
      }
    } finally {
      clearTimeout(timer);
    }
  };
}
