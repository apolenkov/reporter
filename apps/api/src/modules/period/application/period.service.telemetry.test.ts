import { describe, expect, it, vi } from "vitest";

import {
  weeklyreportPeriodStateTransitionsTotal,
  weeklyreportReportsSubmittedTotal,
} from "../../../infrastructure/metrics/metrics.registry.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { PeriodPrometheusTelemetry } from "../infrastructure/period-prometheus-telemetry.adapter.js";
import { type PeriodRepository, PeriodService } from "./period.service";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";
import {
  createSpyRepository,
  getCounterValue,
  headSession,
  noGatingReopenPolicy,
  noopInvalidate,
  reportId,
  type SpyReport,
  toPeriodLifecycleExpectation,
} from "./tests/period-service-harness.js";

describe("PeriodService — manual-publish telemetry", () => {
  it("increments reportsSubmittedTotal once on successful publish of an open period", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "open",
          publishedAt: null,
        },
      ],
    ]);
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      new PeriodPrometheusTelemetry(),
      createNullLogger(),
    );
    const before = await getCounterValue(weeklyreportReportsSubmittedTotal, {
      state: "published",
    });

    await service.publishPeriod(reportId, headSession);

    expect(
      await getCounterValue(weeklyreportReportsSubmittedTotal, {
        state: "published",
      }),
    ).toBe(before + 1);
  });

  it("increments periodStateTransitionsTotal with from:open on successful publish", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "open",
          publishedAt: null,
        },
      ],
    ]);
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      new PeriodPrometheusTelemetry(),
      createNullLogger(),
    );
    const before = await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
      from: "open",
      to: "published",
    });

    await service.publishPeriod(reportId, headSession);

    expect(
      await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
        from: "open",
        to: "published",
      }),
    ).toBe(before + 1);
  });

  it("increments periodStateTransitionsTotal with from:reopened when re-publishing a reopened period", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "reopened",
          publishedAt: null,
        },
      ],
    ]);
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      new PeriodPrometheusTelemetry(),
      createNullLogger(),
    );
    const before = await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
      from: "reopened",
      to: "published",
    });

    await service.publishPeriod(reportId, headSession);

    expect(
      await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
        from: "reopened",
        to: "published",
      }),
    ).toBe(before + 1);
  });

  it("increments NO counters when repository.publishPeriod throws", async () => {
    const repo: PeriodRepository & {
      publishPeriod: ReturnType<typeof vi.fn>;
    } = {
      getReportById(id: string) {
        if (id === reportId) {
          return Promise.resolve({
            id: reportId,
            ...toPeriodLifecycleExpectation({
              id: reportId,
              status: "draft",
              periodStatus: "open",
              publishedAt: null,
              archived: false,
            }),
          });
        }
        return Promise.resolve(null);
      },
      getCurrentEditableId: () => Promise.resolve(reportId),
      getLatestPublishedNonArchivedId: () => Promise.resolve(null),
      getReopenedNonArchivedId: () => Promise.resolve(null),
      publishPeriod: vi.fn(() => {
        return Promise.reject(new Error("DB write failed"));
      }),
      reopenPeriod: vi.fn(() => Promise.resolve(undefined)),
    };
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    const submittedBefore = await getCounterValue(weeklyreportReportsSubmittedTotal, {
      state: "published",
    });
    const transitionsBefore = await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
      from: "open",
      to: "published",
    });

    await expect(service.publishPeriod(reportId, headSession)).rejects.toThrow("DB write failed");

    expect(
      await getCounterValue(weeklyreportReportsSubmittedTotal, {
        state: "published",
      }),
    ).toBe(submittedBefore);
    expect(
      await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
        from: "open",
        to: "published",
      }),
    ).toBe(transitionsBefore);
  });

  it("emits no counters or cache invalidation when the compare-and-set did not transition", async () => {
    // A concurrent publish already transitioned the period: getReportById still
    // reads "open" (it raced ahead of the winner's commit), the service clears
    // its fast-path, but the guarded write reports transitioned:false.
    const invalidateAnalyticsCache = vi.fn(() => Promise.resolve());
    const repo: PeriodRepository = {
      getReportById: () =>
        Promise.resolve({
          id: reportId,
          ...toPeriodLifecycleExpectation({
            id: reportId,
            status: "draft",
            periodStatus: "open",
            publishedAt: null,
            archived: false,
          }),
        }),
      getCurrentEditableId: () => Promise.resolve(reportId),
      getLatestPublishedNonArchivedId: () => Promise.resolve(null),
      getReopenedNonArchivedId: () => Promise.resolve(null),
      publishPeriod: () => Promise.resolve({ transitioned: false, reason: "raced" }),
      reopenPeriod: () => Promise.resolve(),
    };
    const service = new PeriodService(
      repo,
      { invalidateAll: invalidateAnalyticsCache },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    const submittedBefore = await getCounterValue(weeklyreportReportsSubmittedTotal, {
      state: "published",
    });
    const transitionsBefore = await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
      from: "open",
      to: "published",
    });

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual({
      success: true,
      reportId,
    });

    expect(invalidateAnalyticsCache).not.toHaveBeenCalled();
    expect(
      await getCounterValue(weeklyreportReportsSubmittedTotal, {
        state: "published",
      }),
    ).toBe(submittedBefore);
    expect(
      await getCounterValue(weeklyreportPeriodStateTransitionsTotal, {
        from: "open",
        to: "published",
      }),
    ).toBe(transitionsBefore);
  });

  // A committed lifecycle write must not fail the API response because the
  // post-commit cache invalidation rejected; the failure is observed via
  // the injected logger, never propagated.
  it("swallows a cache-invalidation failure without rejecting the publish", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "open",
          publishedAt: null,
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const onSideEffectError = vi.fn();
    const telemetry = {
      recordPublishedReport: vi.fn(),
      recordPeriodPublished: vi.fn(),
    };
    const service = new PeriodService(
      repo,
      { invalidateAll: () => Promise.reject(new Error("cache down")) },
      { getSettings: noGatingReopenPolicy },
      telemetry,
      { warn: onSideEffectError },
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual({
      success: true,
      reportId,
    });
    expect(onSideEffectError).toHaveBeenCalledExactlyOnceWith("publish side-effect failed", {
      error: "cache down",
    });
    expect(telemetry.recordPublishedReport).toHaveBeenCalledTimes(1);
    expect(telemetry.recordPeriodPublished).toHaveBeenCalledExactlyOnceWith("open");
  });

  // The publish still resolves when the post-commit telemetry adapter throws;
  // the failure is observed through the injected logger, never propagated.
  it("swallows a telemetry failure without rejecting the publish", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "open",
          publishedAt: null,
        },
      ],
    ]);
    const repo = createSpyRepository(reports);
    const onSideEffectError = vi.fn();
    const invalidateAnalyticsCache = vi.fn(() => Promise.resolve());
    const service = new PeriodService(
      repo,
      { invalidateAll: invalidateAnalyticsCache },
      { getSettings: noGatingReopenPolicy },
      {
        recordPublishedReport: () => {
          throw new Error("telemetry blip");
        },
        recordPeriodPublished: () => undefined,
      },
      { warn: onSideEffectError },
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual({
      success: true,
      reportId,
    });
    expect(onSideEffectError).toHaveBeenCalledExactlyOnceWith("publish side-effect failed", {
      error: "telemetry blip",
    });
    expect(invalidateAnalyticsCache).toHaveBeenCalledTimes(1);
  });
});
