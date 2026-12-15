import { Logger } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  metricsRegistry,
  weeklyreportActiveLeadsTotal,
  weeklyreportReportsOnTimeRatio,
} from "../../infrastructure/metrics/metrics.registry.js";
import { TelemetryGauges, type TelemetryGaugesPort } from "./telemetry.gauges.js";

function buildPort(opts: {
  onTimeRatio?: number | null;
  activeLeads?: number;
}): TelemetryGaugesPort {
  return {
    onTimeRatioLastNPeriods() {
      return Promise.resolve(opts.onTimeRatio ?? null);
    },
    activeLeadsLastPublishedPeriod() {
      return Promise.resolve(opts.activeLeads ?? 0);
    },
  };
}

// Port whose every query rejects with `error`, driving the DB-outage fault-
// isolation path. Each method genuinely awaits before throwing so the rejection
// is real (mirrors a Prisma failure) and satisfies require-await without a suppression.
function buildThrowingPort(error: Error): TelemetryGaugesPort {
  return {
    async onTimeRatioLastNPeriods() {
      await Promise.resolve();
      throw error;
    },
    async activeLeadsLastPublishedPeriod() {
      await Promise.resolve();
      throw error;
    },
  };
}

async function gaugeValue(gauge: {
  get(): Promise<{
    values: { value: number; labels: Record<string, unknown> }[];
  }>;
}): Promise<number | null> {
  const snapshot = await gauge.get();
  const first = snapshot.values.at(0);
  return first?.value ?? null;
}

describe("TelemetryGauges", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("on-time ratio gauge updates from the port at scrape time", async () => {
    const gauges = new TelemetryGauges(buildPort({ onTimeRatio: 0.85 }));
    gauges.onModuleInit();

    // Asserts the port value (0.85) passes through the gauge unchanged.
    expect(await gaugeValue(weeklyreportReportsOnTimeRatio)).toBeCloseTo(0.85, 12);

    gauges.onModuleDestroy();
  });

  it("active-leads gauge updates from the port at scrape time", async () => {
    const gauges = new TelemetryGauges(buildPort({ activeLeads: 6 }));
    gauges.onModuleInit();

    expect(await gaugeValue(weeklyreportActiveLeadsTotal)).toBe(6);

    gauges.onModuleDestroy();
  });

  it("clears the prior on-time ratio when a later scrape has no data", async () => {
    const onTimeRatioLastNPeriods = vi.fn().mockResolvedValueOnce(0.42).mockResolvedValueOnce(null);
    const port: TelemetryGaugesPort = {
      onTimeRatioLastNPeriods,
      activeLeadsLastPublishedPeriod: vi.fn().mockResolvedValue(0),
    };
    const set = vi.spyOn(weeklyreportReportsOnTimeRatio, "set");
    const gauges = new TelemetryGauges(port);
    gauges.onModuleInit();

    // Asserts the port value passes through unchanged before the no-data transition.
    expect(await gaugeValue(weeklyreportReportsOnTimeRatio)).toBeCloseTo(0.42, 12);
    expect(Number.isNaN(await gaugeValue(weeklyreportReportsOnTimeRatio))).toBe(true);
    expect(set).toHaveBeenNthCalledWith(1, 0.42);
    expect(set).toHaveBeenNthCalledWith(2, Number.NaN);

    gauges.onModuleDestroy();
  });

  it("onModuleDestroy clears the collect callback so a torn-down port does not fire", async () => {
    const gauges = new TelemetryGauges(buildPort({ activeLeads: 9 }));
    gauges.onModuleInit();
    expect(await gaugeValue(weeklyreportActiveLeadsTotal)).toBe(9);

    // Destruction detaches collection. A manual reset therefore remains
    // unchanged when the gauge is read again.
    gauges.onModuleDestroy();
    weeklyreportActiveLeadsTotal.set(0);
    // Re-fetching does not invoke a collection callback.
    expect(await gaugeValue(weeklyreportActiveLeadsTotal)).toBe(0);
  });
});

describe("TelemetryGauges — DB-outage fault isolation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("on-time ratio collect clears the gauge to NaN on a query rejection (stale value is never exported as current)", async () => {
    const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    // Pre-set a sentinel so we can prove the failing collect callback cleared
    // it — the gauge must not keep publishing 0.42 during a DB outage.
    weeklyreportReportsOnTimeRatio.set(0.42);
    const gauges = new TelemetryGauges(buildThrowingPort(new Error("db down")));
    gauges.onModuleInit();

    // gaugeValue triggers the collect callback; it must resolve, not reject.
    expect(Number.isNaN(await gaugeValue(weeklyreportReportsOnTimeRatio))).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("weeklyreportReportsOnTimeRatio"),
      expect.anything(),
    );

    gauges.onModuleDestroy();
  });

  it("active-leads collect clears the gauge to NaN on a query rejection", async () => {
    const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    weeklyreportActiveLeadsTotal.set(7);
    const gauges = new TelemetryGauges(buildThrowingPort(new Error("db down")));
    gauges.onModuleInit();

    expect(Number.isNaN(await gaugeValue(weeklyreportActiveLeadsTotal))).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("weeklyreportActiveLeadsTotal"),
      expect.anything(),
    );

    gauges.onModuleDestroy();
  });

  it("both collect callbacks fail in one cycle: both log, neither propagates", async () => {
    const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const gauges = new TelemetryGauges(buildThrowingPort(new Error("db down")));
    gauges.onModuleInit();

    // Exercise both collect callbacks in the same scrape cycle.
    await gaugeValue(weeklyreportReportsOnTimeRatio);
    await gaugeValue(weeklyreportActiveLeadsTotal);

    expect(errorSpy).toHaveBeenCalledTimes(2);

    gauges.onModuleDestroy();
  });

  it("registry scrape survives failing DB-backed collect callbacks and still emits DB-independent metrics", async () => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const gauges = new TelemetryGauges(buildThrowingPort(new Error("db down")));
    gauges.onModuleInit();

    // Registry.metrics() runs Promise.all over every registered collect
    // callback; without per-callback fault isolation a single rejection
    // here would reject the whole scrape (a 500 to Prometheus).
    const scrape = await metricsRegistry.metrics();

    // Process-level default metrics are always registered and are
    // independent of the DB — they must survive the failing callbacks.
    expect(scrape).toContain("process_cpu");

    gauges.onModuleDestroy();
  });
});
