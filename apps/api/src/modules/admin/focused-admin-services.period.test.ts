import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger";
import {
  createRepository,
  defaultSettings,
  initialSnapshot,
} from "./__tests__/focused-admin-harness.js";
import {
  AdminPeriodOverlapError,
  type PeriodRowFromRepo,
} from "./admin-shared.js";
import {
  makeCreatePeriodRepository,
  makePeriodAwareRepository,
  PERIOD_ID_ARCHIVED,
  PERIOD_ID_OPEN,
  PERIOD_ID_PUBLISHED_FRESH,
  PERIOD_ID_PUBLISHED_STALE,
  periodFixture,
} from "./focused-admin-services.period.fixtures.js";
import { PeriodAdminService } from "./period-admin.service.js";

describe("PeriodAdminService — archive pages (C0455)", () => {
  const newer = periodFixture(PERIOD_ID_ARCHIVED, "archived", {
    periodStart: new Date("2026-05-11T00:00:00Z"),
  });
  const older = periodFixture(PERIOD_ID_PUBLISHED_STALE, "archived");

  function pagedService(rows: PeriodRowFromRepo[]) {
    const repository = createRepository(initialSnapshot);
    const listPeriodsByState = vi.fn().mockResolvedValue(rows);
    return {
      service: new PeriodAdminService(
        { ...repository, listPeriodsByState },
        createNullLogger(),
      ),
      listPeriodsByState,
    };
  }

  it("returns the last row as the cursor when a page is full", async () => {
    const { service, listPeriodsByState } = pagedService([newer, older]);
    const cursor = {
      periodStart: new Date("2026-05-18T00:00:00Z"),
      id: PERIOD_ID_OPEN,
    };

    const page = await service.listPeriodsByState({
      bucket: "archive",
      cursor,
      limit: 2,
    });

    expect(page.periods.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(page.nextCursor).toEqual({
      periodStart: older.periodStart,
      id: older.id,
    });
    expect(listPeriodsByState).toHaveBeenCalledWith({
      states: ["archived"],
      cursor,
      limit: 2,
    });
  });

  it("ends the archive when a page is not full", async () => {
    const { service, listPeriodsByState } = pagedService([older]);

    const page = await service.listPeriodsByState({ bucket: "archive" });

    expect(page.nextCursor).toBeNull();
    expect(listPeriodsByState).toHaveBeenCalledWith({
      states: ["archived"],
      limit: 50,
    });
  });
});

describe("PeriodAdminService — listPeriodsByState", () => {
  it("returns empty when the repository has no matching rows", async () => {
    const service = new PeriodAdminService(
      createRepository(initialSnapshot),
      createNullLogger(),
    );
    const result = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    expect(result).toEqual([]);
  });

  it("active bucket fans out to scheduled+open+published", async () => {
    const fresh = periodFixture(PERIOD_ID_PUBLISHED_FRESH, "published", {
      publishedAt: new Date(Date.now() - 2 * 3_600_000), // 2h ago
      periodStart: new Date("2026-05-04T00:00:00Z"),
    });
    const open = periodFixture(PERIOD_ID_OPEN, "open", {
      periodStart: new Date("2026-05-11T00:00:00Z"),
    });
    const archived = periodFixture(PERIOD_ID_ARCHIVED, "archived");
    const service = new PeriodAdminService(
      makePeriodAwareRepository([fresh, open, archived]),
      createNullLogger(),
    );

    const rows = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(PERIOD_ID_OPEN);
    expect(ids).toContain(PERIOD_ID_PUBLISHED_FRESH);
    expect(ids).not.toContain(PERIOD_ID_ARCHIVED);
  });

  it("archive bucket only contains archived rows", async () => {
    const fresh = periodFixture(PERIOD_ID_PUBLISHED_FRESH, "published");
    const archived = periodFixture(PERIOD_ID_ARCHIVED, "archived");
    const service = new PeriodAdminService(
      makePeriodAwareRepository([fresh, archived]),
      createNullLogger(),
    );

    const rows = (await service.listPeriodsByState({ bucket: "archive" }))
      .periods;
    expect(rows.map((r) => r.id)).toEqual([PERIOD_ID_ARCHIVED]);
  });

  it("canReopen is true for published rows within window", async () => {
    const fresh = periodFixture(PERIOD_ID_PUBLISHED_FRESH, "published", {
      publishedAt: new Date(Date.now() - 2 * 3_600_000), // 2h ago
    });
    const service = new PeriodAdminService(
      makePeriodAwareRepository([fresh], {
        ...defaultSettings,
        allowReopenAfterPublish: true,
        reopenWindowHours: 72,
      }),
      createNullLogger(),
    );

    const rows = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    const row = rows.find((r) => r.id === PERIOD_ID_PUBLISHED_FRESH);
    expect(row?.canReopen).toBe(true);
  });

  it("canReopen is false for published rows outside window", async () => {
    const stale = periodFixture(PERIOD_ID_PUBLISHED_STALE, "published", {
      publishedAt: new Date(Date.now() - 100 * 3_600_000), // 100h ago
    });
    const service = new PeriodAdminService(
      makePeriodAwareRepository([stale], {
        ...defaultSettings,
        allowReopenAfterPublish: true,
        reopenWindowHours: 72,
      }),
      createNullLogger(),
    );

    const rows = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    expect(rows[0]?.canReopen).toBe(false);
  });

  it("canReopen is false when allowReopenAfterPublish=false (master switch)", async () => {
    const fresh = periodFixture(PERIOD_ID_PUBLISHED_FRESH, "published", {
      publishedAt: new Date(Date.now() - 2 * 3_600_000),
    });
    const service = new PeriodAdminService(
      makePeriodAwareRepository([fresh], {
        ...defaultSettings,
        allowReopenAfterPublish: false,
        reopenWindowHours: 72,
      }),
      createNullLogger(),
    );

    const rows = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    expect(rows[0]?.canReopen).toBe(false);
  });

  it("canArchive is true for published not-yet-archived rows", async () => {
    const fresh = periodFixture(PERIOD_ID_PUBLISHED_FRESH, "published");
    const archived = periodFixture(PERIOD_ID_ARCHIVED, "archived");
    const service = new PeriodAdminService(
      makePeriodAwareRepository([fresh, archived]),
      createNullLogger(),
    );
    const active = (await service.listPeriodsByState({ bucket: "active" }))
      .periods;
    expect(active[0]?.canArchive).toBe(true);
    const archive = (await service.listPeriodsByState({ bucket: "archive" }))
      .periods;
    expect(archive[0]?.canArchive).toBe(false);
  });

  it("limit is clamped between 1 and 200", async () => {
    const rows = Array.from({ length: 201 }, (_, index) =>
      periodFixture(crypto.randomUUID(), "published", {
        periodStart: new Date(Date.UTC(2026, 0, index + 1)),
      }),
    );
    const service = new PeriodAdminService(
      makePeriodAwareRepository(rows),
      createNullLogger(),
    );
    // Negative gets clamped to 1, then filtered (and the one row matches).
    const a = (await service.listPeriodsByState({ bucket: "active", limit: 0 }))
      .periods;
    expect(a).toHaveLength(1);
    const b = (
      await service.listPeriodsByState({
        bucket: "active",
        limit: 1000,
      })
    ).periods;
    expect(b).toHaveLength(200);
  });
});

describe("PeriodAdminService — archivePeriod / unarchivePeriod", () => {
  it("archivePeriod flips state + archived on the in-memory row", async () => {
    const open = periodFixture(PERIOD_ID_OPEN, "open");
    const repo = makePeriodAwareRepository([open]);
    const service = new PeriodAdminService(repo, createNullLogger());

    const result = await service.archivePeriod(PERIOD_ID_OPEN);
    expect(result).toEqual({ success: true });

    const rows = (await service.listPeriodsByState({ bucket: "archive" }))
      .periods;
    expect(rows.map((r) => r.id)).toContain(PERIOD_ID_OPEN);
  });

  it("unarchivePeriod returns the derived nextPeriodState", async () => {
    const archived = periodFixture(PERIOD_ID_ARCHIVED, "archived", {
      periodStatus: "published",
    });
    const service = new PeriodAdminService(
      makePeriodAwareRepository([archived]),
      createNullLogger(),
    );

    const result = await service.unarchivePeriod(PERIOD_ID_ARCHIVED);
    expect(result.success).toBe(true);
    expect(result.periodState).toBe("published");
  });

  it("unarchivePeriod restores a future draft as scheduled at the supplied time", async () => {
    const future = periodFixture(PERIOD_ID_ARCHIVED, "archived", {
      periodStatus: "open",
      periodStart: new Date("2026-09-07T00:00:00Z"),
    });
    const service = new PeriodAdminService(
      makePeriodAwareRepository([future]),
      createNullLogger(),
      () => new Date("2026-08-31T12:00:00Z"),
    );

    const result = await service.unarchivePeriod(PERIOD_ID_ARCHIVED);

    expect(result).toEqual({ success: true, periodState: "scheduled" });
  });
});

describe("PeriodAdminService — createPeriodManual", () => {
  it("happy path: mints a period with the supplied non-Monday periodStart", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    const result = await service.createPeriodManual(
      {
        periodStart: new Date("2026-05-20T00:00:00.000Z"),
      },
      // Pin `now` to BEFORE periodStart so the initial state is
      // deterministic ('scheduled').
      { now: new Date("2026-05-11T12:00:00.000Z") },
    );

    expect(result.periodId).toMatch(/^[0-9a-f-]+$/);
    expect(result.periodStart.toISOString()).toBe("2026-05-20T00:00:00.000Z");
    // periodEnd defaults to start + (periodLengthDays - 1) days + 23:59:59.999
    // for the configured 7-day periodLength.
    expect(result.periodEnd.toISOString()).toBe("2026-05-26T23:59:59.999Z");
    // Initial state derives from now-vs-start; periodStart is in the
    // future → 'scheduled'.
    expect(result.periodState).toBe("scheduled");
  });

  it("derives 'open' when periodStart is at or before now", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    const result = await service.createPeriodManual(
      {
        periodStart: new Date("2026-05-04T00:00:00.000Z"),
      },
      { now: new Date("2026-05-11T12:00:00.000Z") },
    );
    expect(result.periodState).toBe("open");
  });

  it("D-8: accepts a custom period that starts on a non-Monday", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    const result = await service.createPeriodManual(
      {
        periodStart: new Date("2026-05-19T00:00:00.000Z"),
      },
      { now: new Date("2026-05-11T12:00:00.000Z") },
    );

    expect(result.periodStart.toISOString()).toBe("2026-05-19T00:00:00.000Z");
    expect(result.periodEnd.toISOString()).toBe("2026-05-25T23:59:59.999Z");

    const last = repo.readLastCreated();
    expect(last?.periodStart.toISOString()).toBe("2026-05-19T00:00:00.000Z");
  });

  it("computes default deadline from AppSettings (defaultDeadlineDays + workingDays + deadlineTime)", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    // defaultSettings: 5 business days mon-fri from Monday 2026-05-04 lands on
    // Monday 2026-05-11; 18:00 Europe/Moscow == 15:00 UTC. Same date math as
    // `computeDeadline` in business-date.ts.
    await service.createPeriodManual({
      periodStart: new Date("2026-05-04T00:00:00.000Z"),
    });

    const last = repo.readLastCreated();
    expect(last).not.toBeNull();
    expect(last?.deadline.toISOString()).toBe("2026-05-11T15:00:00.000Z");
  });

  it("respects explicit periodEnd / deadline / weekLabel overrides", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    const explicitEnd = new Date("2026-05-31T23:59:59.999Z");
    const explicitDeadline = new Date("2026-05-29T15:00:00.000Z");
    await service.createPeriodManual({
      periodStart: new Date("2026-05-25T00:00:00.000Z"),
      periodEnd: explicitEnd,
      deadline: explicitDeadline,
      weekLabel: "Sprint 12 catch-up",
    });

    const last = repo.readLastCreated();
    expect(last?.periodEnd.toISOString()).toBe(explicitEnd.toISOString());
    expect(last?.deadline.toISOString()).toBe(explicitDeadline.toISOString());
    expect(last?.weekLabel).toBe("Sprint 12 catch-up");
  });

  it("rejects when [periodStart, periodEnd] overlaps an existing period", async () => {
    const repo = makeCreatePeriodRepository({
      seedPeriods: [
        {
          id: "existing",
          periodStart: new Date("2026-05-04T00:00:00.000Z"),
          periodEnd: new Date("2026-05-10T23:59:59.999Z"),
        },
      ],
    });
    const service = new PeriodAdminService(repo, createNullLogger());

    await expect(
      service.createPeriodManual({
        // Starts inside the existing period → overlap.
        periodStart: new Date("2026-05-08T00:00:00.000Z"),
      }),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });

  it("rejects when periodEnd < periodStart", async () => {
    const repo = makeCreatePeriodRepository({});
    const service = new PeriodAdminService(repo, createNullLogger());

    await expect(
      service.createPeriodManual({
        periodStart: new Date("2026-05-18T00:00:00.000Z"),
        periodEnd: new Date("2026-05-10T00:00:00.000Z"),
      }),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });
});
