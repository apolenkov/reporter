import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { type Queue, QueueEvents } from "bullmq";

import { errorMessage } from "../../lib/dev-auth-fence/error-message.js";
import { ENV_CONFIG } from "../config/config.module.js";
import type { EnvConfig } from "../config/env.schema";
import { redactEmailAddresses } from "../email/redact-email-addresses.js";
import {
  dlqFailedCurrent,
  dlqFailedTotal,
  queueDepth,
  redisMemoryUsedBytes,
} from "../metrics/metrics.registry.js";
import { closeBullMqResource } from "./bounded-shutdown.js";
import { getBullMQOptions } from "./bullmq-options";
import { QUEUE_NAMES, type QueueName, QueueRegistry } from "./pdf-export/queue-registry.js";

// The registry surface the monitor consumes; narrow so tests inject a
// double without an erasing cast on the nominal QueueRegistry class.
export interface QueueRegistryLike {
  get(name: QueueName): Queue;
}

const DEFAULT_THRESHOLD = 5;
const POLL_INTERVAL_MS = 60_000;
// Warn once usage reaches this fraction of REDIS_MAXMEMORY_BYTES, leaving an
// operator time to act before Redis hits its own cap (and, above that, the
// container OOM-kill).
const REDIS_MEMORY_WARN_RATIO = 0.8;
const PERCENT_SCALE = 100;
const REDIS_MEMORY_WARN_PERCENT = REDIS_MEMORY_WARN_RATIO * PERCENT_SCALE;

export interface RedisMemoryClient {
  readonly info: () => Promise<string>;
  readonly disconnect: () => void;
}

export const DLQ_MEMORY_CLIENT = Symbol("DlqMemoryClient");

// Anchored `used_memory:` match excludes siblings like used_memory_rss/peak.
// Returns null when absent or non-numeric so the gauge is never set bogus.
function parseUsedMemoryBytes(info: string): number | null {
  const match = /^used_memory:(\d+)/m.exec(info);
  if (!match) return null;
  const [, raw] = match;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

// QueueEvents (Redis pub/sub) so any worker's terminal failure increments the
// counter once; Queue handles come from QueueRegistry — only QueueEvents
// subscribers are owned here. Polls failed-count against DLQ_ALERT_THRESHOLD.
@Injectable()
export class DLQMonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DLQMonitorService.name);
  private readonly queueEvents = new Map<QueueName, QueueEvents>();
  private readonly memoryClient: RedisMemoryClient;
  // The interval handle only exists between onModuleInit and onModuleDestroy,
  // so it cannot be a constructor-time readonly.
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(QueueRegistry) private readonly registry: QueueRegistryLike,
    @Inject(ENV_CONFIG) private readonly env: EnvConfig,
    @Inject(DLQ_MEMORY_CLIENT) memoryClient: RedisMemoryClient,
  ) {
    this.memoryClient = memoryClient;
  }

  onModuleInit(): void {
    const bullOptions = getBullMQOptions(this.env);

    for (const name of QUEUE_NAMES) {
      const events = new QueueEvents(name, bullOptions);

      events.on("failed", ({ jobId, failedReason }) => {
        this.recordTerminalFailure(name, jobId, failedReason);
      });

      this.queueEvents.set(name, events);
    }

    // Absent → the named default; a present value is already a validated
    // positive int (env.schema `z.coerce.number()`), so no parse/guard here.
    const threshold = this.env.DLQ_ALERT_THRESHOLD ?? DEFAULT_THRESHOLD;
    this.pollTimer = setInterval(() => {
      void this.pollQueueMetrics(threshold);
      void this.checkRedisMemory();
    }, POLL_INTERVAL_MS);
    // Don't keep the event loop alive on shutdown.
    this.pollTimer.unref();

    this.logger.log(
      `DLQ monitor active for queues=[${QUEUE_NAMES.join(",")}], alert threshold=${threshold}, poll=${POLL_INTERVAL_MS}ms`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      await Promise.all(
        [...this.queueEvents.entries()].map(([name, events]) =>
          closeBullMqResource(`queue events ${name}`, () => events.close(), {
            forceClose: () => events.disconnect(),
          }),
        ),
      );
    } finally {
      this.memoryClient.disconnect();
    }
  }

  // Sole owner of cr_dlq_failed_total — workers must not also inc. QueueEvents
  // 'failed' is published only by the terminal moveToFinished (a retryable
  // failure emits 'waiting'/'delayed' instead), so every received event is a
  // terminal failure — including UnrecoverableError deliveries that never
  // exhausted their retry budget. The event payload is authoritative: the job
  // hash may already be gone through retention or manual removal, and the
  // event must still count.
  private recordTerminalFailure(name: QueueName, jobId: string, failedReason: string): void {
    try {
      dlqFailedTotal.inc({ queue: name });
      this.logger.error(
        `[dlq] job ${jobId} on ${name} failed terminally: ${redactEmailAddresses(failedReason)}`,
      );
    } catch (error) {
      // Don't let metrics-side bookkeeping crash the queue listener.
      this.logger.warn(
        `[dlq] failed to record terminal failure for ${name}/${jobId}: ${errorMessage(error)}`,
      );
    }
  }

  private async pollQueueMetrics(threshold: number): Promise<void> {
    await Promise.all([this.checkThresholds(threshold), this.checkQueueDepths()]);
  }

  private async checkThreshold(threshold: number, name: QueueName): Promise<void> {
    try {
      const count = await this.registry.get(name).getFailedCount();
      dlqFailedCurrent.set({ queue: name }, count);
      if (count > threshold) {
        this.logger.error(
          `[dlq-alert] queue=${name} failedCount=${count} threshold=${threshold} — investigate via /admin/queues`,
        );
      }
    } catch (error) {
      this.logger.warn(`[dlq] threshold check failed for ${name}: ${errorMessage(error)}`);
    }
  }

  private async checkThresholds(threshold: number): Promise<void> {
    for (const name of QUEUE_NAMES) {
      await this.checkThreshold(threshold, name);
    }
  }

  private async checkQueueDepths(): Promise<void> {
    await Promise.all(
      QUEUE_NAMES.map(async (name) => {
        try {
          // getJobCounts is typed as an open Record<string, number>; a state
          // BullMQ did not report means zero jobs in it, not a missing metric.
          const counts = await this.registry.get(name).getJobCounts();
          queueDepth.set({ queue: name, state: "waiting" }, counts.waiting ?? 0);
          queueDepth.set({ queue: name, state: "active" }, counts.active ?? 0);
          queueDepth.set({ queue: name, state: "delayed" }, counts.delayed ?? 0);
        } catch (error) {
          this.logger.warn(`[queue-depth] poll failed for ${name}: ${errorMessage(error)}`);
        }
      }),
    );
  }

  private async checkRedisMemory(): Promise<void> {
    try {
      const used = parseUsedMemoryBytes(await this.memoryClient.info());
      if (used === null) {
        this.logger.warn("[redis-mem] used_memory absent from INFO reply — skipping this poll");
        return;
      }
      redisMemoryUsedBytes.set(used);
      const cap = this.env.REDIS_MAXMEMORY_BYTES;
      if (used >= cap * REDIS_MEMORY_WARN_RATIO) {
        this.logger.warn(
          `[redis-mem] used_memory=${used}B has crossed ${REDIS_MEMORY_WARN_PERCENT}% of cap=${cap}B — Redis nearing its memory limit`,
        );
      }
    } catch (error) {
      this.logger.warn(`[redis-mem] memory poll failed: ${errorMessage(error)}`);
    }
  }
}
