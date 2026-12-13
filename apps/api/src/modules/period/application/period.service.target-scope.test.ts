import { describe, expect, it, vi } from "vitest";

import { weeklyreportReportsSubmittedTotal } from "../../../infrastructure/metrics/metrics.registry.js";
import { createNullLogger } from "../../../lib/logger.js";
import {
  adminSession,
  archivedReportId,
  createSpyRepository,
  getCounterValue,
  headSession,
  noGatingReopenPolicy,
  noopInvalidate,
  openReport,
  otherReportId,
  publishedReport,
  reopenedReport,
  reportId,
  type SpyReport,
  toPeriodLifecycleExpectation,
} from "./__tests__/period-service-harness.js";
import {
  PeriodNotFoundError,
  type PeriodRepository,
  PeriodScopeError,
  PeriodService,
} from "./period.service";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";

describe("PeriodService — publish target scope", () => {
  it("head publishes the active editable period", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([[reportId, openReport(reportId)]]),
    );
    const service = new PeriodService(
      repo,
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
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      reportId,
      headSession.userId,
      expect.objectContaining({
        periodStatus: "open",
      }),
    );
  });

  it("rejects a head publishing a stale/foreign editable id (not the active period)", async () => {
    // reportId is the resolved active editable id (inserted first); otherReportId
    // is an older editable period the head must not be able to target.
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, openReport(reportId)],
        [otherReportId, openReport(otherReportId)],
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

  it("lets an admin publish an arbitrary non-archived editable id", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, openReport(reportId)],
        [otherReportId, openReport(otherReportId)],
      ]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    // reportId is the resolved active id; an admin still publishes the OTHER one.
    await expect(
      service.publishPeriod(otherReportId, adminSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      otherReportId,
      adminSession.userId,
      expect.objectContaining({
        periodStatus: "open",
      }),
    );
  });

  it("rejects an archived target for a head", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [archivedReportId, openReport(archivedReportId, true)],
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
      service.publishPeriod(archivedReportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.publishPeriod).not.toHaveBeenCalled();
  });

  it("rejects an archived target for an admin", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [archivedReportId, openReport(archivedReportId, true)],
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
      service.publishPeriod(archivedReportId, adminSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.publishPeriod).not.toHaveBeenCalled();
  });

  it("maps a missing report to PeriodNotFoundError, not a bare Error", async () => {
    const service = new PeriodService(
      createSpyRepository(new Map()),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodNotFoundError);
  });

  it("rejects a head publish when no active editable period exists (no write, no telemetry)", async () => {
    // Fail-closed: the target clears the gates but the server resolves NO
    // active editable period (e.g. a future scheduled target excluded by
    // periodStart<=now). The mock decouples getReportById from the resolver.
    const target = openReport(reportId);
    const publishPeriod = vi.fn(() =>
      Promise.resolve({ transitioned: true as const }),
    );
    const repo: PeriodRepository = {
      getReportById: () =>
        Promise.resolve({
          id: target.id,
          ...toPeriodLifecycleExpectation(target),
        }),
      getCurrentEditableId: () => Promise.resolve(null),
      getLatestPublishedNonArchivedId: () => Promise.resolve(null),
      getReopenedNonArchivedId: () => Promise.resolve(null),
      publishPeriod,
      reopenPeriod: vi.fn(() => Promise.resolve()),
    };
    const before = await getCounterValue(weeklyreportReportsSubmittedTotal, {
      state: "published",
    });
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.publishPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(publishPeriod).not.toHaveBeenCalled();
    expect(
      await getCounterValue(weeklyreportReportsSubmittedTotal, {
        state: "published",
      }),
    ).toBe(before);
  });
});

describe("PeriodService — reopen target scope", () => {
  it("head reopens the latest published non-archived period", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([[reportId, publishedReport(reportId)]]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.reopenPeriod(reportId, headSession)).resolves.toEqual({
      success: true,
      reportId,
    });
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      reportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: true },
    );
  });

  it("rejects a head reopening a stale published id (not the latest)", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, publishedReport(reportId)],
        [otherReportId, publishedReport(otherReportId)],
      ]),
    );
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    // reportId is the resolved latest published id; otherReportId is stale.
    await expect(
      service.reopenPeriod(otherReportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("lets an admin reopen an arbitrary non-archived published id", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, publishedReport(reportId)],
        [otherReportId, publishedReport(otherReportId)],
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
      service.reopenPeriod(otherReportId, adminSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      otherReportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: false },
    );
  });

  it("rejects an archived published target for a head", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [archivedReportId, publishedReport(archivedReportId, true)],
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
      service.reopenPeriod(archivedReportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("rejects an archived published target for an admin", async () => {
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [archivedReportId, publishedReport(archivedReportId, true)],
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
      service.reopenPeriod(archivedReportId, adminSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("resolves the latest published NON-archived id when the newest published row is archived", async () => {
    // The newest published row is archived; an older one is non-archived. The
    // reopen resolver must skip the archived newest and return the older id,
    // and a head reopening that id succeeds.
    const repo = createSpyRepository(
      new Map<string, SpyReport>([
        [reportId, publishedReport(reportId, true)],
        [otherReportId, publishedReport(otherReportId, false)],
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
      service.reopenPeriod(otherReportId, headSession),
    ).resolves.toEqual({ success: true, reportId: otherReportId });
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      otherReportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: true },
    );

    // The archived newest is itself rejected by the archived guard.
    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
  });

  it("maps a missing report to PeriodNotFoundError", async () => {
    const service = new PeriodService(
      createSpyRepository(new Map()),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodNotFoundError);
  });

  it("rejects a head reopen when no latest published target exists (no write, no cache invalidation)", async () => {
    // Fail-closed: the target clears the not-found/archived/published gates but
    // the server resolves NO latest published non-archived target. Decoupled mock.
    const target = publishedReport(reportId);
    const reopenPeriod = vi.fn(() => Promise.resolve());
    const invalidate = vi.fn(() => Promise.resolve(undefined));
    const repo: PeriodRepository = {
      getReportById: () =>
        Promise.resolve({
          id: target.id,
          ...toPeriodLifecycleExpectation(target),
        }),
      getCurrentEditableId: () => Promise.resolve(null),
      getLatestPublishedNonArchivedId: () => Promise.resolve(null),
      getReopenedNonArchivedId: () => Promise.resolve(null),
      publishPeriod: vi.fn(() =>
        Promise.resolve({ transitioned: true as const }),
      ),
      reopenPeriod,
    };
    const service = new PeriodService(
      repo,
      { invalidateAll: invalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(reopenPeriod).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe("PeriodService — reopen → republish & single-active-reopen guard", () => {
  it("lets a head republish a reopened period even when a newer open period is the current editable", async () => {
    // Steady state: week N is published, week N+1 is open and resolves as the
    // current editable. A head reopens N and must republish it; strict equality
    // against the current editable would brick this legitimate flow.
    const reports = new Map<string, SpyReport>([
      [otherReportId, openReport(otherReportId)],
      [reportId, publishedReport(reportId)],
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
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      reportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: true },
    );

    await expect(service.publishPeriod(reportId, headSession)).resolves.toEqual(
      {
        success: true,
        reportId,
      },
    );
    expect(repo.publishPeriod).toHaveBeenCalledWith(
      reportId,
      headSession.userId,
      expect.objectContaining({
        periodStatus: "reopened",
      }),
    );
  });

  it("rejects a head reopening a second period while another is already reopened (walk-back guard)", async () => {
    // otherReportId is already reopened; reportId is the latest published
    // non-archived target. Allowing this reopen would let a head walk back
    // through history and republish each older period — forbidden for a non-admin.
    const reports = new Map<string, SpyReport>([
      [otherReportId, reopenedReport(otherReportId)],
      [reportId, publishedReport(reportId)],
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
      service.reopenPeriod(reportId, headSession),
    ).rejects.toBeInstanceOf(PeriodScopeError);
    expect(repo.reopenPeriod).not.toHaveBeenCalled();
  });

  it("lets an admin reopen a second period while another is reopened (recovery path)", async () => {
    const reports = new Map<string, SpyReport>([
      [otherReportId, reopenedReport(otherReportId)],
      [reportId, publishedReport(reportId)],
    ]);
    const repo = createSpyRepository(reports);
    const service = new PeriodService(
      repo,
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );

    await expect(service.reopenPeriod(reportId, adminSession)).resolves.toEqual(
      { success: true, reportId },
    );
    expect(repo.reopenPeriod).toHaveBeenCalledWith(
      reportId,
      expect.objectContaining({
        periodStatus: "published",
      }),
      { enforceSingleReopen: false },
    );
  });
});
