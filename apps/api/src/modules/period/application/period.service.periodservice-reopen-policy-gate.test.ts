import { MS_PER_HOUR } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger.js";
import {
  createSpyRepository,
  headSession,
  noGatingReopenPolicy,
  noopInvalidate,
  reportId,
  type SpyReport,
} from "./__tests__/period-service-harness.js";
import { PeriodAccessError, PeriodService } from "./period.service";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";

describe("PeriodService — reopen policy gate", () => {
  it("throws PeriodAccessError when allowReopenAfterPublish=false", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(),
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: () => Promise.resolve(undefined) },
      {
        getSettings: () =>
          Promise.resolve({
            allowReopenAfterPublish: false,
            reopenWindowHours: 72,
          }),
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodAccessError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("throws PeriodAccessError when reopen window has expired", async () => {
    const publishedAt = new Date(Date.now() - 100 * MS_PER_HOUR);
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt,
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: () => Promise.resolve(undefined) },
      {
        getSettings: () =>
          Promise.resolve({
            allowReopenAfterPublish: true,
            reopenWindowHours: 72,
          }),
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodAccessError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("throws PeriodAccessError when a positive window has no publishedAt", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt: null,
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      {
        getSettings: () =>
          Promise.resolve({
            allowReopenAfterPublish: true,
            reopenWindowHours: 72,
          }),
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toMatchObject({
      name: "PeriodAccessError",
      message:
        "Published period is missing publishedAt; reopen window cannot be enforced.",
    });
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("allows reopen within the window", async () => {
    const publishedAt = new Date(Date.now() - 2 * MS_PER_HOUR);
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt,
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: () => Promise.resolve(undefined) },
      {
        getSettings: () =>
          Promise.resolve({
            allowReopenAfterPublish: true,
            reopenWindowHours: 72,
          }),
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.reopenPeriod(reportId, headSession);
    expect(repo.reopenPeriod).toHaveBeenCalledOnce();
  });

  it("a permissive policy (allow + zero window) permits reopen", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(0),
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.reopenPeriod(reportId, headSession);
    expect(repo.reopenPeriod).toHaveBeenCalledOnce();
  });
});

// The window edge is what the admin list mirrors via `canReopen`; frozen time
// is the only way to land exactly on `publishedAt + reopenWindowHours`.
describe("PeriodService — reopen window boundary", () => {
  const NOW = new Date("2026-05-14T09:00:00.000Z");

  afterEach(() => {
    vi.useRealTimers();
  });

  const reopenAtWindowAge = async (ageMs: number): Promise<boolean> => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(NOW.getTime() - ageMs),
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      {
        getSettings: () =>
          Promise.resolve({
            allowReopenAfterPublish: true,
            reopenWindowHours: 72,
          }),
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    return service.reopenPeriod(reportId, headSession).then(
      () => true,
      () => false,
    );
  };

  it("allows reopen at the exact window boundary", async () => {
    await expect(reopenAtWindowAge(72 * MS_PER_HOUR)).resolves.toBe(true);
  });

  it("rejects reopen one millisecond past the boundary", async () => {
    await expect(reopenAtWindowAge(72 * MS_PER_HOUR + 1)).resolves.toBe(false);
  });
});
