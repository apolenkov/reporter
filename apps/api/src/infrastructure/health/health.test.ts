import { Logger } from "@nestjs/common";
import type { HealthIndicatorResult } from "@nestjs/terminus";
import { HealthIndicatorService } from "@nestjs/terminus";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueueRegistry } from "../bullmq/queue-registry.js";
import { WorkerLivenessRegistry } from "../bullmq/worker-liveness.registry.js";
import { ENV_CONFIG } from "../config/config.module.js";
import type { EnvConfig } from "../config/env.schema.js";
import { BullMQHealthIndicator } from "./bullmq.health.js";
import { HealthController } from "./health.controller.js";
import { PdfRendererHealthIndicator } from "./pdf-renderer.health.js";
import { PrismaHealthIndicator } from "./prisma.health.js";
import { READINESS_PROBE_TIMEOUT_MS } from "./readiness-timeout.js";
import { RedisHealthIndicator } from "./redis.health.js";

// lazyConnect keeps the constructed client from opening a socket; the tests
// override the client anyway, so only the host/port shape is needed.
const STUB_ENV = {
  REDIS_DB: 15,
  REDIS_HOST: "localhost",
  REDIS_PORT: 6379,
} as EnvConfig;

const explicitInjectionToken = (
  target: abstract new (...args: never[]) => unknown,
  index: number,
): unknown => {
  const metadata = Reflect.getMetadata("self:paramtypes", target) as
    readonly { readonly index: number; readonly param: unknown }[] | undefined;
  return metadata?.find((entry) => entry.index === index)?.param;
};

describe("health provider composition", () => {
  it("injects the canonical queue registry into BullMQ readiness", () => {
    expect(explicitInjectionToken(BullMQHealthIndicator, 0)).toBe(
      QueueRegistry,
    );
    expect(explicitInjectionToken(BullMQHealthIndicator, 1)).toBe(
      WorkerLivenessRegistry,
    );
  });

  it.each([
    [RedisHealthIndicator, 0],
    [PrismaHealthIndicator, 1],
    [BullMQHealthIndicator, 2],
    [PdfRendererHealthIndicator, 0],
  ] as const)(
    "%s declares its HealthIndicatorService injection token for the tsx runtime",
    (provider, index) => {
      expect(explicitInjectionToken(provider, index)).toBe(
        HealthIndicatorService,
      );
    },
  );

  it("injects EnvConfig into the renderer indicator for GOTENBERG_URL", () => {
    expect(explicitInjectionToken(PdfRendererHealthIndicator, 1)).toBe(
      ENV_CONFIG,
    );
  });
});

describe("HealthController", () => {
  const threshold = 1_610_612_736;

  function makeController() {
    const check = vi.fn(
      async (indicators: (() => Promise<HealthIndicatorResult>)[]) => {
        const results = await Promise.all(indicators.map((run) => run()));
        return results.reduce<Record<string, unknown>>(
          (acc, result) => ({ ...acc, ...result }),
          {},
        );
      },
    );
    const health = { check };
    const memory = {
      checkHeap: vi.fn().mockResolvedValue({ memory_heap: { status: "up" } }),
    };
    const up = (key: string): HealthIndicatorResult => ({
      [key]: { status: "up" },
    });
    const prismaHealth = {
      isHealthy: vi.fn((key: string) => Promise.resolve(up(key))),
    };
    const redisHealth = {
      isHealthy: vi.fn((key: string) => Promise.resolve(up(key))),
    };
    const bullmqHealth = {
      isHealthy: vi.fn((key: string) => Promise.resolve(up(key))),
    };
    const pdfRendererHealth = {
      isHealthy: vi.fn((key: string) => Promise.resolve(up(key))),
    };
    const env = {
      HEAP_HEALTH_THRESHOLD_BYTES: threshold,
    } as EnvConfig;
    const controller = new HealthController(
      health,
      memory,
      prismaHealth,
      redisHealth,
      bullmqHealth,
      pdfRendererHealth,
      env,
    );
    return {
      controller,
      memory,
      prismaHealth,
      redisHealth,
      bullmqHealth,
      pdfRendererHealth,
    };
  }

  it("liveness response carries no memory_heap result", async () => {
    const { controller, memory } = makeController();

    const result = await controller.liveness();

    expect(result).not.toHaveProperty("memory_heap");
    expect(memory.checkHeap).not.toHaveBeenCalled();
  });

  it("readiness calls checkHeap with the threshold from EnvConfig", async () => {
    const { controller, memory, prismaHealth, redisHealth, bullmqHealth } =
      makeController();

    const result = await controller.readiness();

    expect(prismaHealth.isHealthy).toHaveBeenCalledExactlyOnceWith("database");
    expect(redisHealth.isHealthy).toHaveBeenCalledExactlyOnceWith("redis");
    expect(bullmqHealth.isHealthy).toHaveBeenCalledExactlyOnceWith("bullmq");
    expect(memory.checkHeap).toHaveBeenCalledWith("memory_heap", threshold);
    expect(result).toMatchObject({ memory_heap: { status: "up" } });
  });

  it("readiness aggregates only its own dependency set, never the renderer", async () => {
    const { controller, pdfRendererHealth } = makeController();

    const result = await controller.readiness();

    expect(pdfRendererHealth.isHealthy).not.toHaveBeenCalled();
    expect(Object.keys(result).sort()).toEqual([
      "bullmq",
      "database",
      "memory_heap",
      "redis",
    ]);
  });

  it("the dedicated renderer route probes pdf_renderer without joining readiness", async () => {
    const { controller, pdfRendererHealth, redisHealth } = makeController();
    pdfRendererHealth.isHealthy.mockResolvedValueOnce({
      pdf_renderer: { status: "down" },
    });

    const result = await controller.pdfRenderer();

    expect(pdfRendererHealth.isHealthy).toHaveBeenCalledExactlyOnceWith(
      "pdf_renderer",
    );
    expect(result).toMatchObject({ pdf_renderer: { status: "down" } });
    expect(redisHealth.isHealthy).not.toHaveBeenCalled();
  });
});

describe("PrismaHealthIndicator", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function makeIndicator() {
    const prisma = { $queryRaw: vi.fn() };
    const indicator = new PrismaHealthIndicator(
      prisma,
      new HealthIndicatorService(),
    );
    return { indicator, prisma };
  }

  it("returns up result keyed `database` when SELECT 1 succeeds", async () => {
    const { indicator, prisma } = makeIndicator();
    prisma.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);

    const result = await indicator.isHealthy("database");

    expect(result).toMatchObject({ database: { status: "up" } });
  });

  it("returns down result keyed `database` when SELECT 1 throws (does NOT throw)", async () => {
    const { indicator, prisma } = makeIndicator();
    prisma.$queryRaw.mockRejectedValue(new Error("connection refused"));

    const result = await indicator.isHealthy("database");

    expect(result).toMatchObject({ database: { status: "down" } });
  });

  it("returns down when SELECT 1 does not settle before the readiness deadline", async () => {
    vi.useFakeTimers();
    const { indicator, prisma } = makeIndicator();
    prisma.$queryRaw.mockImplementation(
      () => new Promise<never>(() => undefined),
    );

    const resultPromise = indicator.isHealthy("database");
    await vi.advanceTimersByTimeAsync(READINESS_PROBE_TIMEOUT_MS);

    await expect(resultPromise).resolves.toMatchObject({
      database: { status: "down" },
    });
  });

  it("does not leak the raw database error into the readiness body (logs it internally instead)", async () => {
    const { indicator, prisma } = makeIndicator();
    const errorSpy = vi
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => undefined);
    prisma.$queryRaw.mockRejectedValue(
      new Error('password authentication failed for user "app_user"'),
    );

    const result = await indicator.isHealthy("database");

    expect(JSON.stringify(result)).not.toContain("app_user");
    expect(JSON.stringify(result)).not.toContain("authentication");
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("database readiness check failed"),
      expect.objectContaining({
        error: 'password authentication failed for user "app_user"',
      }),
    );
  });
});

describe("RedisHealthIndicator", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns up result keyed `redis` when ping succeeds", async () => {
    const indicator = new RedisHealthIndicator(
      new HealthIndicatorService(),
      STUB_ENV,
    );
    // Override the internal redis client with a stub that never opens a socket
    const redisMock = {
      ping: vi.fn().mockResolvedValue("PONG"),
      disconnect: vi.fn(),
    };
    Object.assign(indicator, { redis: redisMock });

    const result = await indicator.isHealthy("redis");

    expect(result).toMatchObject({ redis: { status: "up" } });
  });

  it("returns down result keyed `redis` when ping throws (does NOT throw)", async () => {
    const indicator = new RedisHealthIndicator(
      new HealthIndicatorService(),
      STUB_ENV,
    );
    const redisMock = {
      ping: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
      disconnect: vi.fn(),
    };
    Object.assign(indicator, { redis: redisMock });

    const result = await indicator.isHealthy("redis");

    expect(result).toMatchObject({ redis: { status: "down" } });
  });

  it("returns down when ping does not settle before the readiness deadline", async () => {
    vi.useFakeTimers();
    const indicator = new RedisHealthIndicator(
      new HealthIndicatorService(),
      STUB_ENV,
    );
    const redisMock = {
      ping: vi.fn(() => new Promise<never>(() => undefined)),
      disconnect: vi.fn(),
    };
    Object.assign(indicator, { redis: redisMock });

    const resultPromise = indicator.isHealthy("redis");
    await vi.advanceTimersByTimeAsync(READINESS_PROBE_TIMEOUT_MS);

    await expect(resultPromise).resolves.toMatchObject({
      redis: { status: "down" },
    });
  });

  it("logs a safe structured reason when ping fails", async () => {
    const warning = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => undefined);
    const indicator = new RedisHealthIndicator(
      new HealthIndicatorService(),
      STUB_ENV,
    );
    Object.assign(indicator, {
      redis: {
        ping: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
        disconnect: vi.fn(),
      },
    });

    await indicator.isHealthy("redis");

    expect(warning).toHaveBeenCalledWith("redis readiness check failed", {
      error: "ECONNREFUSED",
    });
    warning.mockRestore();
  });

  it("disconnects without issuing a Redis command on module destroy", () => {
    const indicator = new RedisHealthIndicator(
      new HealthIndicatorService(),
      STUB_ENV,
    );
    const redisMock = {
      ping: vi.fn(),
      disconnect: vi.fn(),
    };
    Object.assign(indicator, { redis: redisMock });

    indicator.onModuleDestroy();

    expect(redisMock.disconnect).toHaveBeenCalledOnce();
  });
});
