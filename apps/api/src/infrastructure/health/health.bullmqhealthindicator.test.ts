import { Logger } from "@nestjs/common";
import { HealthIndicatorService } from "@nestjs/terminus";
import type { Queue } from "bullmq";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueueRegistry } from "../bullmq/queue-registry.js";
import { WorkerLivenessRegistry } from "../bullmq/worker-liveness.registry.js";
import type { EnvConfig } from "../config/env.schema.js";
import { BullMQHealthIndicator } from "./bullmq.health.js";
import { PdfRendererHealthIndicator } from "./pdf-renderer.health.js";
import { READINESS_PROBE_TIMEOUT_MS } from "./readiness-timeout.js";

const RENDERER_ENV = {
  GOTENBERG_URL: "http://gotenberg:3000",
} as EnvConfig;

describe("BullMQHealthIndicator", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function makeQueue(counts: { waiting: number; active: number }): Queue {
    return {
      getJobCounts: vi.fn().mockResolvedValue(counts),
    } as unknown as Queue;
  }

  function readyWorkers() {
    const registry = new WorkerLivenessRegistry();
    const handle = { isPaused: () => false, isRunning: () => true };
    registry.register("pdf-export", handle).markReady();
    registry.register("email-reminder", handle).markReady();
    registry.register("ai-provider-test", handle).markReady();
    registry.register("semantic-index", handle).markReady();
    return registry;
  }

  function makeIndicator(
    pdfCounts = { waiting: 2, active: 1 },
    emailCounts = { waiting: 0, active: 0 },
  ) {
    const pdfQueue = makeQueue(pdfCounts);
    const emailQueue = makeQueue(emailCounts);
    const aiQueue = makeQueue({ waiting: 0, active: 0 });
    const semanticQueue = makeQueue({ waiting: 0, active: 0 });
    const indicator = new BullMQHealthIndicator(
      new QueueRegistry([emailQueue, pdfQueue, aiQueue, semanticQueue]),
      readyWorkers(),
      new HealthIndicatorService(),
    );
    return { indicator, pdfQueue, emailQueue, aiQueue, semanticQueue };
  }

  it("returns up result keyed `bullmq` with per-queue counts when queues are healthy", async () => {
    const { indicator } = makeIndicator(
      { waiting: 3, active: 1 },
      { waiting: 0, active: 2 },
    );

    const result = await indicator.isHealthy("bullmq");

    expect(result).toMatchObject({
      bullmq: {
        status: "up",
        queues: {
          "pdf-export": { waiting: 3, active: 1 },
          "email-reminder": { waiting: 0, active: 2 },
          "ai-provider-test": { waiting: 0, active: 0 },
          "semantic-index": { waiting: 0, active: 0 },
        },
      },
    });
  });

  it.each(["Queue unavailable", "timed out: sensitive-timeout-marker"])(
    "returns down without exposing %s and logs it internally",
    async (message) => {
      const pdfQueue = {
        getJobCounts: vi.fn().mockRejectedValue(new Error(message)),
      } as unknown as Queue;
      const emailQueue = {
        getJobCounts: vi.fn().mockResolvedValue({ waiting: 0, active: 0 }),
      } as unknown as Queue;
      const errorSpy = vi
        .spyOn(Logger.prototype, "error")
        .mockImplementation(() => undefined);
      const indicator = new BullMQHealthIndicator(
        new QueueRegistry([
          emailQueue,
          pdfQueue,
          makeQueue({ waiting: 0, active: 0 }),
          makeQueue({ waiting: 0, active: 0 }),
        ]),
        readyWorkers(),
        new HealthIndicatorService(),
      );

      const result = await indicator.isHealthy("bullmq");

      expect(result).toEqual({ bullmq: { status: "down" } });
      expect(JSON.stringify(result)).not.toContain(message);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining("bullmq readiness probe failed"),
        expect.objectContaining({ error: message }),
      );
    },
  );

  it("checks every canonical queue and fails readiness when one is unavailable", async () => {
    const queues = [
      makeQueue({ waiting: 0, active: 0 }),
      makeQueue({ waiting: 0, active: 0 }),
      {
        getJobCounts: vi.fn().mockRejectedValue(new Error("AI queue down")),
      } as unknown as Queue,
      makeQueue({ waiting: 0, active: 0 }),
    ] as const;
    const indicator = new BullMQHealthIndicator(
      new QueueRegistry(queues),
      readyWorkers(),
      new HealthIndicatorService(),
    );

    await expect(indicator.isHealthy("bullmq")).resolves.toMatchObject({
      bullmq: { status: "down" },
    });
    for (const queue of queues)
      expect(queue.getJobCounts).toHaveBeenCalledOnce();
  });

  it("returns down on timeout and safely absorbs a later queue rejection", async () => {
    vi.useFakeTimers();
    const pending = Promise.withResolvers<{
      waiting: number;
      active: number;
    }>();
    const queue = {
      getJobCounts: vi.fn(() => pending.promise),
    } as unknown as Queue;
    const indicator = new BullMQHealthIndicator(
      new QueueRegistry([queue, queue, queue, queue]),
      readyWorkers(),
      new HealthIndicatorService(),
    );

    const resultPromise = indicator.isHealthy("bullmq");
    const settled = vi.fn();
    void resultPromise.then(settled);
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    const result = await resultPromise;
    expect(result).toEqual({ bullmq: { status: "down" } });
    expect(settled).toHaveBeenCalledOnce();

    pending.reject(new Error("late queue failure"));
    await Promise.resolve();
  });

  it("returns down without probing queues while a required worker is stopped", async () => {
    const pdfQueue = makeQueue({ waiting: 0, active: 0 });
    const emailQueue = makeQueue({ waiting: 0, active: 0 });
    const aiQueue = makeQueue({ waiting: 0, active: 0 });
    const semanticQueue = makeQueue({ waiting: 0, active: 0 });
    const registry = readyWorkers();
    const stopped = { isPaused: () => false, isRunning: () => false };
    registry.register("email-reminder", stopped).markReady();
    const indicator = new BullMQHealthIndicator(
      new QueueRegistry([emailQueue, pdfQueue, aiQueue, semanticQueue]),
      registry,
      new HealthIndicatorService(),
    );

    await expect(indicator.isHealthy("bullmq")).resolves.toMatchObject({
      bullmq: {
        status: "down",
        workers: { "email-reminder": "stopped", "pdf-export": "ready" },
      },
    });
    expect(pdfQueue.getJobCounts).not.toHaveBeenCalled();
    expect(emailQueue.getJobCounts).not.toHaveBeenCalled();
  });

  it("recovers after the stopped worker is replaced and reports ready", async () => {
    const pdfQueue = makeQueue({ waiting: 0, active: 0 });
    const emailQueue = makeQueue({ waiting: 0, active: 0 });
    const aiQueue = makeQueue({ waiting: 0, active: 0 });
    const semanticQueue = makeQueue({ waiting: 0, active: 0 });
    const registry = readyWorkers();
    const stopped = { isPaused: () => false, isRunning: () => false };
    registry.register("pdf-export", stopped).markReady();
    const indicator = new BullMQHealthIndicator(
      new QueueRegistry([emailQueue, pdfQueue, aiQueue, semanticQueue]),
      registry,
      new HealthIndicatorService(),
    );
    await expect(indicator.isHealthy("bullmq")).resolves.toMatchObject({
      bullmq: { status: "down" },
    });

    const replacement = { isPaused: () => false, isRunning: () => true };
    registry.register("pdf-export", replacement).markReady();

    await expect(indicator.isHealthy("bullmq")).resolves.toMatchObject({
      bullmq: { status: "up" },
    });
  });
});

describe("PdfRendererHealthIndicator", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function makeIndicator() {
    return new PdfRendererHealthIndicator(
      new HealthIndicatorService(),
      RENDERER_ENV,
    );
  }

  function okResponse() {
    return {
      ok: true,
      status: 200,
      body: { cancel: vi.fn().mockResolvedValue(undefined) },
    } as unknown as Response;
  }

  it("probes {GOTENBERG_URL}/health and reports up on a 2xx", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse());
    vi.stubGlobal("fetch", fetchMock);
    const indicator = makeIndicator();

    const result = await indicator.isHealthy("pdf_renderer");

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "http://gotenberg:3000/health",
      expect.objectContaining({
        signal: expect.any(AbortSignal) as AbortSignal,
      }),
    );
    expect(result).toEqual({ pdf_renderer: { status: "up" } });
  });

  it("reports down on a transport failure without leaking the error", async () => {
    const warnSpy = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("ENOTFOUND gotenberg")),
    );
    const indicator = makeIndicator();

    const result = await indicator.isHealthy("pdf_renderer");

    expect(result).toEqual({ pdf_renderer: { status: "down" } });
    expect(JSON.stringify(result)).not.toContain("ENOTFOUND");
    expect(warnSpy).toHaveBeenCalledWith(
      "pdf renderer health probe failed",
      expect.objectContaining({ error: "ENOTFOUND gotenberg" }),
    );
  });

  it("reports down on a non-ok response and releases the body", async () => {
    const body = { cancel: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        body,
      }),
    );
    const indicator = makeIndicator();

    const result = await indicator.isHealthy("pdf_renderer");

    expect(result).toEqual({ pdf_renderer: { status: "down" } });
    expect(body.cancel).toHaveBeenCalledOnce();
  });

  it("reports down when the probe does not settle before the deadline and aborts the fetch", async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn((_: string, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined;
        return new Promise<never>(() => undefined);
      }),
    );
    const indicator = makeIndicator();

    const resultPromise = indicator.isHealthy("pdf_renderer");
    await vi.advanceTimersByTimeAsync(READINESS_PROBE_TIMEOUT_MS);

    await expect(resultPromise).resolves.toEqual({
      pdf_renderer: { status: "down" },
    });
    expect(capturedSignal?.aborted).toBe(true);
  });
});
