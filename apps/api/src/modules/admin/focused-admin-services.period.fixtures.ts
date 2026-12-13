import type { AppSettings } from "@weeklyreport/shared";
import type { PeriodState } from "@weeklyreport/shared";

import {
  createRepository,
  defaultSettings,
  initialSnapshot,
} from "./__tests__/focused-admin-harness.js";
import {
  type AdminRepository,
  type PeriodRowFromRepo,
} from "./admin-shared.js";

export const PERIOD_ID_OPEN = "11111111-1111-4111-8111-111111111101";

export const PERIOD_ID_PUBLISHED_FRESH = "11111111-1111-4111-8111-111111111102";

export const PERIOD_ID_PUBLISHED_STALE = "11111111-1111-4111-8111-111111111103";

export const PERIOD_ID_ARCHIVED = "11111111-1111-4111-8111-111111111104";

export function periodFixture(
  id: string,
  state: PeriodRowFromRepo["periodState"],
  overrides: Partial<PeriodRowFromRepo> = {},
): PeriodRowFromRepo {
  return {
    id,
    periodStart: new Date("2026-05-04T00:00:00Z"),
    periodEnd: new Date("2026-05-10T23:59:59Z"),
    deadline: new Date("2026-05-09T18:00:00Z"),
    publishedAt: state === "published" ? new Date() : null,
    periodState: state,
    periodStatus:
      state === "published" || state === "archived" ? "published" : "open",
    archived: state === "archived",
    autoPublished: false,
    autoArchived: state === "archived",
    submittedCount: 0,
    totalCount: 6,
    weekLabel: null,
    ...overrides,
  };
}

export function makePeriodAwareRepository(
  rows: PeriodRowFromRepo[],
  settings: AppSettings = defaultSettings,
): AdminRepository {
  const base = createRepository(initialSnapshot, settings);
  const store = rows.map((r) => ({ ...r }));
  return {
    ...base,
    listPeriodsByState(filter) {
      return Promise.resolve(
        store
          .filter((r) => filter.states.includes(r.periodState))
          .slice(0, filter.limit)
          .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime()),
      );
    },
    archivePeriod(periodId) {
      const row = store.find((r) => r.id === periodId);
      if (!row) return Promise.reject(new Error("not found"));
      row.archived = true;
      row.periodState = "archived";
      return Promise.resolve();
    },
    unarchivePeriod(
      periodId,
      now = new Date(),
    ): Promise<{ nextPeriodState: PeriodState }> {
      const row = store.find((r) => r.id === periodId);
      if (!row) return Promise.reject(new Error("not found"));
      const next: PeriodState =
        row.periodStatus === "published"
          ? "published"
          : row.periodStart.getTime() > now.getTime()
            ? "scheduled"
            : "open";
      row.archived = false;
      row.periodState = next;
      return Promise.resolve({ nextPeriodState: next });
    },
  };
}

export function makeCreatePeriodRepository(opts: {
  seedPeriods?: { id: string; periodStart: Date; periodEnd: Date }[];
  settings?: AppSettings;
}): AdminRepository & {
  // Test-only inspector for the row the service asked the repo to mint.
  readLastCreated(): {
    periodStart: Date;
    periodEnd: Date;
    deadline: Date;
    weekLabel: string | null;
    periodState: string;
  } | null;
} {
  const base = createRepository(
    initialSnapshot,
    opts.settings ?? defaultSettings,
  );
  const seed = [...(opts.seedPeriods ?? [])];
  let lastCreated: ReturnType<
    ReturnType<typeof makeCreatePeriodRepository>["readLastCreated"]
  > = null;
  let counter = 0;
  return {
    ...base,
    findOverlappingPeriod(input) {
      // Closed-interval overlap includes touching endpoints.
      const hit = seed
        .filter(
          (p) =>
            p.periodStart.getTime() <= input.periodEnd.getTime() &&
            p.periodEnd.getTime() >= input.periodStart.getTime(),
        )
        .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
        .at(0);
      return Promise.resolve(
        hit
          ? {
              id: hit.id,
              periodStart: hit.periodStart,
              periodEnd: hit.periodEnd,
            }
          : null,
      );
    },
    createPeriodManual(input) {
      counter += 1;
      const id = `11111111-1111-4111-8111-1111111110${String(counter).padStart(
        2,
        "0",
      )}`;
      lastCreated = {
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        deadline: input.deadline,
        weekLabel: input.weekLabel,
        periodState: input.periodState,
      };
      seed.push({
        id,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
      });
      return Promise.resolve({
        id,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        deadline: input.deadline,
        periodState: input.periodState,
      });
    },
    readLastCreated() {
      return lastCreated;
    },
  };
}

export interface EditableRow {
  id: string;
  periodStart: Date;
  periodEnd: Date;
  deadline: Date | null;
  weekLabel: string | null;
  periodState: "scheduled" | "open" | "published" | "archived";
}

export function makeUpdatePeriodRepository(opts: {
  // Pre-seeded periods used by both the read + overlap paths.
  seedPeriods: EditableRow[];
  settings?: AppSettings;
}): AdminRepository & {
  readLastUpdated(): {
    reportId: string;
    data: {
      periodStart?: Date;
      periodEnd?: Date;
      deadline?: Date | null;
      weekLabel?: string | null;
    };
  } | null;
} {
  const base = createRepository(
    initialSnapshot,
    opts.settings ?? defaultSettings,
  );
  const rows = new Map<string, EditableRow>(
    opts.seedPeriods.map((row) => [row.id, { ...row }]),
  );
  let lastUpdated: ReturnType<
    ReturnType<typeof makeUpdatePeriodRepository>["readLastUpdated"]
  > = null;
  return {
    ...base,
    findOverlappingPeriod(input) {
      // Closed-interval overlap with optional self-exclusion.
      const hit = [...rows.values()]
        .filter((row) => (input.excludeId ? row.id !== input.excludeId : true))
        .filter(
          (row) =>
            row.periodStart.getTime() <= input.periodEnd.getTime() &&
            row.periodEnd.getTime() >= input.periodStart.getTime(),
        )
        .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
        .at(0);
      return Promise.resolve(
        hit
          ? {
              id: hit.id,
              periodStart: hit.periodStart,
              periodEnd: hit.periodEnd,
            }
          : null,
      );
    },
    readPeriodById(periodId) {
      const row = rows.get(periodId);
      return Promise.resolve(row ? { ...row } : null);
    },
    updatePeriodManual(input) {
      const row = rows.get(input.reportId);
      if (!row) {
        return Promise.reject(new Error("test repo: row not found"));
      }
      const next: EditableRow = {
        ...row,
        ...(input.data.periodStart !== undefined
          ? { periodStart: input.data.periodStart }
          : {}),
        ...(input.data.periodEnd !== undefined
          ? { periodEnd: input.data.periodEnd }
          : {}),
        ...(input.data.deadline !== undefined
          ? { deadline: input.data.deadline }
          : {}),
        ...(input.data.weekLabel !== undefined
          ? { weekLabel: input.data.weekLabel }
          : {}),
      };
      rows.set(input.reportId, next);
      lastUpdated = { reportId: input.reportId, data: input.data };
      return Promise.resolve({ ...next });
    },
    readLastUpdated() {
      return lastUpdated;
    },
  };
}

export const SEED_ROW_ID = "55555555-5555-4555-8555-555555555501";

export const SEED_OTHER_ID = "55555555-5555-4555-8555-555555555502";

export function defaultEditSeed(): EditableRow[] {
  return [
    {
      id: SEED_ROW_ID,
      periodStart: new Date("2026-05-04T00:00:00.000Z"),
      periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      deadline: new Date("2026-05-09T15:00:00.000Z"),
      weekLabel: "Sprint 11",
      periodState: "open",
    },
  ];
}
