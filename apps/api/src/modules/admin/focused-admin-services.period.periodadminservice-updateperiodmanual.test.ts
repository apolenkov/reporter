import { describe, expect, it } from "vitest";

import { createNullLogger } from "../../lib/logger";
import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  AdminPeriodNotFoundError,
  AdminPeriodOverlapError,
} from "./admin-shared.js";
import {
  defaultEditSeed,
  makeUpdatePeriodRepository,
  SEED_OTHER_ID,
  SEED_ROW_ID,
} from "./focused-admin-services.period.fixtures.js";
import { PeriodAdminService } from "./period-admin.service.js";

describe("PeriodAdminService — updatePeriodManual", () => {
  it("happy path: applies the diff and returns the updated row", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    const { result, diff } = await service.updatePeriodManual({
      reportId: SEED_ROW_ID,
      deadline: new Date("2026-05-10T15:00:00.000Z"),
      weekLabel: "Sprint 11 (extended)",
    });

    expect(result.periodId).toBe(SEED_ROW_ID);
    expect(expectDefined(result.deadline).toISOString()).toBe(
      "2026-05-10T15:00:00.000Z",
    );
    expect(result.weekLabel).toBe("Sprint 11 (extended)");
    // Diff carries only the two changed fields.
    expect(Object.keys(diff).sort()).toEqual(["deadline", "weekLabel"]);
    expect(expectDefined(diff.deadline?.from).toISOString()).toBe(
      "2026-05-09T15:00:00.000Z",
    );
    expect(diff.weekLabel?.from).toBe("Sprint 11");
    // Repository write only carries the changed keys.
    const last = repo.readLastUpdated();
    expect(last?.reportId).toBe(SEED_ROW_ID);
    expect(Object.keys(last?.data ?? {}).sort()).toEqual([
      "deadline",
      "weekLabel",
    ]);
  });

  it("allows clearing weekLabel via explicit null", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    const { result, diff } = await service.updatePeriodManual({
      reportId: SEED_ROW_ID,
      weekLabel: null,
    });

    expect(result.weekLabel).toBeNull();
    expect(diff.weekLabel).toEqual({ from: "Sprint 11", to: null });
  });

  it("rejects when reportId does not resolve", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    await expect(
      service.updatePeriodManual({
        reportId: "00000000-0000-4000-8000-000000000000",
        deadline: new Date("2026-05-10T15:00:00.000Z"),
      }),
    ).rejects.toBeInstanceOf(AdminPeriodNotFoundError);
  });

  it("rejects when shifted envelope overlaps a DIFFERENT existing period", async () => {
    const repo = makeUpdatePeriodRepository({
      seedPeriods: [
        ...defaultEditSeed(),
        {
          id: SEED_OTHER_ID,
          periodStart: new Date("2026-05-11T00:00:00.000Z"),
          periodEnd: new Date("2026-05-17T23:59:59.999Z"),
          deadline: new Date("2026-05-16T15:00:00.000Z"),
          weekLabel: "Sprint 12",
          periodState: "scheduled",
        },
      ],
    });
    const service = new PeriodAdminService(repo, createNullLogger());

    // Try to push SEED_ROW_ID's end into the SEED_OTHER_ID window.
    await expect(
      service.updatePeriodManual({
        reportId: SEED_ROW_ID,
        periodEnd: new Date("2026-05-12T23:59:59.999Z"),
      }),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });

  it("self-edit on the same envelope does NOT trigger overlap (excludeId works)", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    // Shifting deadline only — envelope keys unchanged — should not even
    // touch the overlap gate. Then shift periodEnd to the same value
    // (a no-op for periodEnd, change deadline) → still safe.
    const { result } = await service.updatePeriodManual({
      reportId: SEED_ROW_ID,
      periodEnd: new Date("2026-05-10T23:59:59.999Z"), // same as seed
      deadline: new Date("2026-05-10T15:00:00.000Z"),
    });
    expect(expectDefined(result.deadline).toISOString()).toBe(
      "2026-05-10T15:00:00.000Z",
    );
  });

  it("no-op (zero changed fields) short-circuits without audit / write", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    const { result, diff } = await service.updatePeriodManual({
      reportId: SEED_ROW_ID,
      // All values match the seed.
      periodStart: new Date("2026-05-04T00:00:00.000Z"),
      periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      deadline: new Date("2026-05-09T15:00:00.000Z"),
      weekLabel: "Sprint 11",
    });

    expect(diff).toEqual({});
    expect(result.periodId).toBe(SEED_ROW_ID);
    // Repository write skipped entirely.
    expect(repo.readLastUpdated()).toBeNull();
  });

  it("rejects when supplied periodEnd < periodStart", async () => {
    const repo = makeUpdatePeriodRepository({ seedPeriods: defaultEditSeed() });
    const service = new PeriodAdminService(repo, createNullLogger());

    await expect(
      service.updatePeriodManual({
        reportId: SEED_ROW_ID,
        periodStart: new Date("2026-05-20T00:00:00.000Z"),
        periodEnd: new Date("2026-05-19T00:00:00.000Z"),
      }),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });
});
