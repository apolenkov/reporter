import { describe, expect, it, vi } from "vitest";

import { weeklyreportReportsSubmittedTotal } from "../../../infrastructure/metrics/metrics.registry.js";
import { createNullLogger } from "../../../lib/logger.js";
import {
  adminSession,
  createSpyRepository,
  getCounterValue,
  headSession,
  noGatingReopenPolicy,
  noopInvalidate,
  openReport,
  otherReportId,
  reopenedReport,
  reportId,
  type SpyReport,
  toPeriodLifecycleExpectation,
} from "./__tests__/period-service-harness.js";
import {
  type PeriodRepository,
  PeriodScopeError,
  PeriodService,
} from "./period.service";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";

describe("PeriodService — publish reopened-target scope", () => {
  it("lets a head publish the single active reopened period (its own)", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([[reportId, reopenedReport(reportId)]]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      { success: true, reportId },
    );
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      reportId,
      headSession.userId,
      expect.objectContaining({
        periodStatus: "reopened",
      }),
    );
  });

  it("rejects a head publishing a reopened target that is not the single active reopened period", async () => {
    // reportId is the single active reopened period the resolver returns;
    // otherReportId is a SECOND reopened row, reachable only via an admin
    // reopen. A head must not be able to publish it (the closed bypass).
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, reopenedReport(reportId)],
        [otherReportId, reopenedReport(otherReportId)],
      ]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(otherReportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.publishPeriod).not.toHaveBeenCalled();
  });

  it("lets an admin publish any reopened target (reopen→fix→republish preserved)", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, reopenedReport(reportId)],
        [otherReportId, reopenedReport(otherReportId)],
      ]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(otherReportId, adminSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      otherReportId,
      adminSession.userId,
      expect.objectContaining({
        periodStatus: "reopened",
      }),
    );
  });
});

describe("PeriodService — archive-in-window publish outcome", () => {
  // The pre-write read sees a non-archived open period (raced ahead of the
  // archive's commit), so the service clears its archived gate and calls the
  // repo; the CAS then reports the archive that landed in the window.
  function repoWithOutcome(
    publish: ReturnType<typeof vi.fn>,
  ): PeriodRepository {
    return {
      getReportById: () =>
        Promise.resolve({
          id: reportId,
          ...toPeriodLifecycleExpectation(openReport(reportId)),
        }),
      getCurrentEditableId: () => Promise.resolve(reportId),
      getLatestPublishedNonArchivedId: () => Promise.resolve(null),
      getReopenedNonArchivedId: () => Promise.resolve(null),
      publishPeriod: publish as PeriodRepository["publishPeriod"],
      reopenPeriod: () => Promise.resolve(),
    };
  }

  it("throws PeriodScopeError and emits no telemetry when the period was archived in the window", async () => {
    const invalidateAnalyticsCache = vi.fn(() => Promise.resolve());
    const publish = vi.fn(() =>
      Promise.resolve({ transitioned: false as const, reason: "archived" }),
    );
    const service = new PeriodService(
      repoWithOutcome(publish),
      { invalidateAll: invalidateAnalyticsCache },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    const before = await getCounterValue(weeklyreportReportsSubmittedTotal, {
      state: "published",
    });

    await expect(
      service.publishPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);

    expect(invalidateAnalyticsCache).not.toHaveBeenCalled();
    expect(
      await getCounterValue(weeklyreportReportsSubmittedTotal, {
        state: "published",
      }),
    ).toBe(before);
  });

  it("returns idempotent success with no side-effects when a concurrent publish won (raced)", async () => {
    const invalidateAnalyticsCache = vi.fn(() => Promise.resolve());
    const publish = vi.fn(() =>
      Promise.resolve({ transitioned: false as const, reason: "raced" }),
    );
    const service = new PeriodService(
      repoWithOutcome(publish),
      { invalidateAll: invalidateAnalyticsCache },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      { success: true, reportId },
    );
    expect(invalidateAnalyticsCache).not.toHaveBeenCalled();
  });
});
