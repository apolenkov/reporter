import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger.js";
import {
  archivedReportId,
  createSpyRepository,
  headSession,
  noGatingReopenPolicy,
  noopInvalidate,
  otherReportId,
  reportId,
  type SpyReport,
} from "./__tests__/period-service-harness.js";
import {
  PeriodAccessError,
  PeriodNotFoundError,
  PeriodScopeError,
  PeriodService,
  PeriodStaleStateError,
} from "./period.service";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";

describe("PeriodService — publishPeriod (unit)", () => {
  it("calls repository.publishPeriod with correct args", async () => {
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
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.publishPeriod(reportId, headSession);

    expect(repo.publishPeriod).toHaveBeenCalledOnce();
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      reportId,
      headSession.userId,
      expect.objectContaining({
        periodStatus: "open",
      }),
    );
  });

  it("returns the reportId in the success result", async () => {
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
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    const result = await service.publishPeriod(reportId, headSession);

    expect(result.reportId).toBe(reportId);
    expect(result.success).toBe(true);
  });

  it("throws PeriodNotFoundError when report is missing", async () => {
    const service = new PeriodService(
      createSpyRepository(new Map()),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).rejects.toThrow(
      PeriodNotFoundError,
    );
  });

  it("returns idempotent success without a write when period is already published", async () => {
    // A retry landing after the winner committed (double-click, second tab)
    // already has the desired state — publish-compare-and-set semantics: no
    // error, no second write, no counters.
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
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      { success: true, reportId },
    );
    expect(repo.publishPeriod).not.toHaveBeenCalled();
  });

  it("never consults the active-period resolver on the already-published fast path", async () => {
    // Gate order: the fast return precedes the non-admin scope assert, so a
    // retry that changes nothing is answered with success instead of a scope
    // denial for a period that is no longer the active one.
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
      [
        otherReportId,
        {
          id: otherReportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(),
        },
      ],
    ]);
    const base = createSpyRepository(reports);
    const getCurrentEditableId = vi.fn(() => base.getCurrentEditableId());
    const service = new PeriodService(
      { ...base, getCurrentEditableId },
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(otherReportId, headSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });

    expect(getCurrentEditableId).not.toHaveBeenCalled();
    expect(base.publishPeriod).not.toHaveBeenCalled();
  });

  it("denies an archived period even when it is already published", async () => {
    // Gate order: the archived check precedes the already-published fast
    // return, so an archived row can never be answered with success.
    const reports = new Map<string, SpyReport>([
      [
        archivedReportId,
        {
          id: archivedReportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(),
          archived: true,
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

    await expect(
      service.publishPeriod(archivedReportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.publishPeriod).not.toHaveBeenCalled();
  });

  it("publish-then-reopen-then-publish cycle works", async () => {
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
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.publishPeriod(reportId, headSession);
    expect(repo.publishPeriod).toHaveBeenCalledOnce();

    await service.reopenPeriod(reportId, headSession);
    expect(repo.reopenPeriod).toHaveBeenCalledOnce();

    // A reopened period is publishable again, so this second publish writes.
    await service.publishPeriod(reportId, headSession);
    expect(repo.publishPeriod).toHaveBeenCalledTimes(2);
  });

  it("invalidates analytics cache on successful publish", async () => {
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
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.publishPeriod(reportId, headSession);

    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("does NOT invalidate analytics cache on idempotent already-published success", async () => {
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
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      { success: true, reportId },
    );

    expect(invalidate).not.toHaveBeenCalled();
  });

  it("does NOT invalidate analytics cache when publish fails (archived)", async () => {
    const reports = new Map<string, SpyReport>([
      [
        reportId,
        {
          id: reportId,
          status: "draft",
          periodStatus: "open",
          publishedAt: null,
          archived: true,
        },
      ],
    ]);
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(reportId, headSession),
    ).rejects.toThrow();

    expect(invalidate).not.toHaveBeenCalled();
  });

  it("maps a stale compare-and-set outcome to PeriodStaleStateError without side effects", async () => {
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
    const base = createSpyRepository(reports);
    const publishPeriod = vi.fn(() =>
      Promise.resolve({
        transitioned: false as const,
        reason: "stale" as const,
      }),
    );
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const service = new PeriodService(
      { ...base, publishPeriod },
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodStaleStateError);
    expect(publishPeriod).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
    expect(reports.get(reportId)?.periodStatus).toBe("open");
  });

  it("different reports are independent", async () => {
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
      [
        otherReportId,
        {
          id: otherReportId,
          status: "published",
          periodStatus: "published",
          publishedAt: new Date(),
        },
      ],
    ]);
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      {
        success: true,
        reportId,
      },
    );

    // The other report is already published: idempotent success, not an error.
    await expect(
      service.publishPeriod(otherReportId, headSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });
  });
});

describe("PeriodService — reopenPeriod (unit)", () => {
  it("calls repository.reopenPeriod with correct reportId", async () => {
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
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.reopenPeriod(reportId, headSession);

    expect(repo.reopenPeriod).toHaveBeenCalledOnce();
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      reportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: true },
    );
  });

  it("does not call repository when period is not published", async () => {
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
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.reopenPeriod(reportId, headSession)).rejects.toThrow();
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("invalidates analytics cache on successful reopen", async () => {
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
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.reopenPeriod(reportId, headSession);

    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("double reopen of a reopened period fails", async () => {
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
    const service = new PeriodService(
      createSpyRepository(reports),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await service.reopenPeriod(reportId, headSession);

    // The first reopen left periodStatus='reopened', so the second no longer
    // meets the published precondition.
    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodAccessError);
  });
});
