import type { QueryObserverResult } from "@tanstack/react-query";

import { makeQueryState, type QueryStateInput } from "../../../test-utils/query-state";

export interface QueryState {
  readonly data?: unknown;
  readonly error?: Error | null;
  readonly status?: "pending" | "error" | "success";
  readonly fetchStatus?: "fetching" | "paused" | "idle";
  readonly refetch?: () => Promise<unknown>;
  readonly dataUpdatedAt?: number;
}

export const ACTIVE_WEEKLY = {
  status: "active",
  reportId: "report-1",
  weekLabel: "Week 20",
  periodStart: new Date("2026-05-11T00:00:00.000Z"),
  periodEnd: new Date("2026-05-17T23:59:59.000Z"),
  deadline: null,
  periodStatus: "open",
  submissionCount: 2,
  activeDeadlineReminderRuleId: "a0000000-0000-4000-a000-000000000600",
  leadSections: [],
  organizationTimeZone: "Europe/Moscow",
};

export const ACTIVE_ACTIVITY = {
  reportId: "report-1",
  periodStatus: "open",
  rows: [],
};

export const queryStates = new Map<string, QueryObserverResult>();

export function setQueryState(key: string, overrides: QueryState): void {
  const input = {
    data: overrides.data,
    ...(overrides.error ? { error: overrides.error } : {}),
    ...(overrides.status ? { status: overrides.status } : {}),
    ...(overrides.fetchStatus ? { fetchStatus: overrides.fetchStatus } : {}),
    ...(overrides.refetch ? { refetch: overrides.refetch } : {}),
    ...(overrides.dataUpdatedAt ? { dataUpdatedAt: overrides.dataUpdatedAt } : {}),
  } satisfies QueryStateInput<unknown>;
  queryStates.set(key, makeQueryState(input));
}
