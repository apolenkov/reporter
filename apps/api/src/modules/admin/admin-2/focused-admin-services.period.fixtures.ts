import type { AppSettings } from "@weeklyreport/shared";
import type { PeriodState } from "@weeklyreport/shared";

import {
  type AdminRepository,
  type PeriodRowFromRepo,
} from "../admin-reopen-request-lifecycle/admin-shared.js";
import {
  createRepository,
  defaultSettings,
  initialSnapshot,
} from "../tests/focused-admin-harness.js";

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
    periodStatus: state === "published" || state === "archived" ? "published" : "open",
    archived: state === "archived",
    autoPublished: false,
    autoArchived: state === "archived",
    submittedCount: 0,
    totalCount: 6,
    weekLabel: null,
    ...overrides,
  };
}

// The fake store changes its own copies of the rows.
type StoredPeriod = { -readonly [Key in keyof PeriodRowFromRepo]: PeriodRowFromRepo[Key] };

function archiveStoredPeriod(store: StoredPeriod[], periodId: string): Promise<void> {
  const row = store.find((r) => r.id === periodId);
  if (!row) return Promise.reject(new Error("not found"));
  row.archived = true;
  row.periodState = "archived";
  return Promise.resolve();
}

function periodStateAfterUnarchive(row: PeriodRowFromRepo, now: Date): PeriodState {
  if (row.periodStatus === "published") return "published";
  return row.periodStart.getTime() > now.getTime() ? "scheduled" : "open";
}

function unarchiveStoredPeriod(
  store: StoredPeriod[],
  periodId: string,
  now: Date,
): Promise<{ nextPeriodState: PeriodState }> {
  const row = store.find((r) => r.id === periodId);
  if (!row) return Promise.reject(new Error("not found"));
  const next = periodStateAfterUnarchive(row, now);
  row.archived = false;
  row.periodState = next;
  return Promise.resolve({ nextPeriodState: next });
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
    archivePeriod: (periodId) => archiveStoredPeriod(store, periodId),
    unarchivePeriod: (periodId, now) => unarchiveStoredPeriod(store, periodId, now),
  };
}

interface PeriodSpan {
  id: string;
  periodStart: Date;
  periodEnd: Date;
}

// Closed-interval overlap includes touching endpoints.
function findLatestOverlap(
  periods: readonly PeriodSpan[],
  range: { periodStart: Date; periodEnd: Date },
): PeriodSpan | null {
  const hit = periods
    .filter(
      (p) =>
        p.periodStart.getTime() <= range.periodEnd.getTime() &&
        p.periodEnd.getTime() >= range.periodStart.getTime(),
    )
    .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
    .at(0);
  return hit ? { id: hit.id, periodStart: hit.periodStart, periodEnd: hit.periodEnd } : null;
}

interface CreatedPeriod {
  periodStart: Date;
  periodEnd: Date;
  deadline: Date;
  weekLabel: string | null;
  periodState: string;
}

export function makeCreatePeriodRepository(opts: {
  seedPeriods?: PeriodSpan[];
  settings?: AppSettings;
}): AdminRepository & {
  // Test-only inspector for the row the service asked the repo to mint.
  readLastCreated(): CreatedPeriod | null;
} {
  const base = createRepository(initialSnapshot, opts.settings ?? defaultSettings);
  const seed = [...(opts.seedPeriods ?? [])];
  let lastCreated: CreatedPeriod | null = null;
  let counter = 0;
  return {
    ...base,
    findOverlappingPeriod: (input) => Promise.resolve(findLatestOverlap(seed, input)),
    createPeriodManual(input) {
      counter += 1;
      const id = `11111111-1111-4111-8111-1111111110${String(counter).padStart(2, "0")}`;
      const { periodStart, periodEnd, deadline, weekLabel, periodState } = input;
      lastCreated = { periodStart, periodEnd, deadline, weekLabel, periodState };
      seed.push({ id, periodStart, periodEnd });
      return Promise.resolve({ id, periodStart, periodEnd, deadline, periodState });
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

interface UpdatedPeriod {
  reportId: string;
  data: {
    periodStart?: Date;
    periodEnd?: Date;
    deadline?: Date | null;
    weekLabel?: string | null;
  };
}

function periodsExcept(rows: ReadonlyMap<string, EditableRow>, excludeId?: string): EditableRow[] {
  return [...rows.values()].filter((row) => (excludeId ? row.id !== excludeId : true));
}

function applyPeriodPatch(row: EditableRow, data: UpdatedPeriod["data"]): EditableRow {
  return {
    ...row,
    ...(data.periodStart !== undefined ? { periodStart: data.periodStart } : {}),
    ...(data.periodEnd !== undefined ? { periodEnd: data.periodEnd } : {}),
    ...(data.deadline !== undefined ? { deadline: data.deadline } : {}),
    ...(data.weekLabel !== undefined ? { weekLabel: data.weekLabel } : {}),
  };
}

export function makeUpdatePeriodRepository(opts: {
  // Pre-seeded periods used by both the read + overlap paths.
  seedPeriods: EditableRow[];
  settings?: AppSettings;
}): AdminRepository & { readLastUpdated(): UpdatedPeriod | null } {
  const base = createRepository(initialSnapshot, opts.settings ?? defaultSettings);
  const rows = new Map<string, EditableRow>(opts.seedPeriods.map((row) => [row.id, { ...row }]));
  let lastUpdated: UpdatedPeriod | null = null;
  return {
    ...base,
    findOverlappingPeriod: (input) =>
      Promise.resolve(findLatestOverlap(periodsExcept(rows, input.excludeId), input)),
    readPeriodById(periodId) {
      const row = rows.get(periodId);
      return Promise.resolve(row ? { ...row } : null);
    },
    updatePeriodManual(input) {
      const row = rows.get(input.reportId);
      if (!row) {
        return Promise.reject(new Error("test repo: row not found"));
      }
      const next = applyPeriodPatch(row, input.data);
      rows.set(input.reportId, next);
      lastUpdated = { reportId: input.reportId, data: input.data };
      return Promise.resolve({ ...next });
    },
    readLastUpdated: () => lastUpdated,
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
