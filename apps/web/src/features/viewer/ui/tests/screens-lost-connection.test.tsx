// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/head/admin",
  useSearchParams: () => new URLSearchParams(),
}));

import { TrendsPageClient } from "../../../../app/(app)/reports/trends/trends-page-client";
import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { ADMIN_TABS } from "../../../admin/model/admin-tab-dependencies";
import { AdminPanel } from "../../../admin/ui/activities-table/admin-panel";
import { DashboardPage } from "../../../dashboard/ui/dashboard-page";
import { HeadReportShell } from "../../../report-pages/ui/head/head-report-shell";
import {
  makeWeeklyReportData,
  REPORT_ID,
} from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { ViewerReportShell } from "../viewer-report-shell";

const missing = new Set<string>();
const link = { offline: false };
// Enough of every answer for each screen to show loaded data.
const PERIODS = { periods: [], nextCursor: null };
const REPORT = { ...makeWeeklyReportData("open"), organizationTimeZone: "UTC" };
const DATA: Record<string, unknown> = {
  "weeklyReport.get": REPORT,
  "reports.compiledHistory": { entries: [], truncated: false },
  "review.dashboard": [],
  "activity.live": { reportId: REPORT_ID, periodStatus: "open", rows: [] },
  "analytics.trafficLightHistory": {
    periods: [],
    rows: [],
    openRisks: [],
    newRisksWithoutProduct: [],
  },
  "analytics.leadVelocity": [],
  "admin.listReopenRequests": { items: [], nextCursor: null },
  "admin.pendingReopenCount": { count: 0 },
  "admin.dlqCount": { count: 0, byQueue: [] },
  "admin.jobs.listFailed": { jobs: [], nextCursor: null },
  "admin.jobs.listPdfRecovery": { items: [], nextCursor: null },
  "admin.actionLog.list": { items: [], nextCursor: null },
  "admin.listPeriodsByState": PERIODS,
  "admin.listStageAssignmentCounts": [],
  "admin.listProductGroupOwnership": [],
  "admin.listStages": [],
  "projectActivity.list": [],
  "admin.snapshot": {
    users: [],
    groups: [],
    projects: [],
    periods: [],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  },
  "admin.getSettings": {
    autoCreatePeriods: true,
    defaultDeadlineDays: 5,
    periodLengthDays: 7,
    workingDays: [1, 2, 3, 4, 5],
    gracePeriodHours: 0,
    allowLateSubmissions: true,
    autoPublishAfterDeadline: false,
    autoArchiveWeeksAfterPublish: 8,
    defaultTimezone: "UTC",
    defaultReminderAudience: "all",
    notificationFromEmail: null,
    notifyLeadOnReturnedSection: false,
    deadlineTime: "18:00",
  },
  "admin.getOrganization": {
    id: "singleton",
    shortName: "Demo",
    fullName: "Example Department",
    createdAt: new Date("2026-05-10T00:00:00Z"),
    updatedAt: new Date("2026-05-10T00:00:00Z"),
  },
  "admin.aiProvider.get": {
    enabled: true,
    availability: "available",
    runtimeFailure: null,
    activeRevisionId: null,
    profileCapabilities: [],
    active: null,
    revisions: [],
  },
  "admin.aiPrompts.list": { features: [] },
};

function read(path: string) {
  return () => {
    if (link.offline) return Promise.reject(new Error("offline"));
    if (!(path in DATA)) missing.add(path);
    return Promise.resolve(path in DATA ? DATA[path] : null);
  };
}

function node(path: readonly string[]): unknown {
  const name = path.join(".");
  const key = [[...path]];
  const calls: Record<string, unknown> = {
    queryOptions: (input: unknown) => ({ queryKey: [...key, { input }], queryFn: read(name) }),
    infiniteQueryOptions: (input: unknown) => ({
      queryKey: [...key, { input, type: "infinite" }],
      queryFn: read(name),
      initialPageParam: undefined,
      getNextPageParam: () => undefined,
    }),
    mutationOptions: (options: object = {}) => ({ ...options, mutationFn: read(name) }),
    pathFilter: (filters: object = {}) => ({ ...filters, queryKey: key }),
    queryFilter: () => ({ queryKey: key }),
    infiniteQueryFilter: () => ({ queryKey: key }),
    queryKey: () => key,
    infiniteQueryKey: () => key,
  };
  return new Proxy(calls, {
    get: (target, property: string) => target[property] ?? node([...path, property]),
  });
}

const SESSION: SessionState = {
  user: { id: "head-1", name: "Head", email: "head@example.com", role: "admin" },
  organization: { shortName: "Demo", fullName: "Example Department", timeZone: "UTC" },
  isLoading: false,
  isAuthenticated: true,
};

const SCREENS: readonly (readonly [string, ReactNode])[] = [
  ["head report", <HeadReportShell key="hr" reportId={REPORT_ID} mode="form" />],
  ["viewer report", <ViewerReportShell key="vr" reportId={REPORT_ID} mode="form" />],
  ["head slides", <HeadReportShell key="hs" reportId={REPORT_ID} mode="slides" />],
  ["viewer slides", <ViewerReportShell key="vs" reportId={REPORT_ID} mode="slides" />],
  ["dashboard", <DashboardPage key="d" />],
  ["trends", <TrendsPageClient key="t" />],
  ...ADMIN_TABS.map((tab) => [`admin ${tab}`, <AdminPanel key={tab} activeTab={tab} />] as const),
];

const FAILURE = /could not|couldn.t|unavailable|failed to|not refreshed|did not load/i;

function messages(): string[] {
  const blocks = [
    ...document.querySelectorAll(
      "[data-testid='stale-data-notice'], [data-testid='stale-data-line'], [role='alert']",
    ),
  ];
  const loose = [...document.querySelectorAll("body *")].filter(
    (element) =>
      !blocks.some((block) => block.contains(element)) &&
      [...element.childNodes].some(
        (child) => child.nodeType === Node.TEXT_NODE && FAILURE.test(child.textContent ?? ""),
      ),
  );
  return [...blocks, ...loose].map((element) => element.textContent);
}

describe("every main screen says a lost connection once", () => {
  it.each(SCREENS)("%s", async (_name, ui) => {
    link.offline = false;
    missing.clear();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <SessionContext.Provider value={SESSION}>
          <TRPCProxyContext.Provider value={node([]) as TRPCProxy}>{ui}</TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    // The slide deck is a separate chunk: let it arrive.
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect([...missing]).toEqual([]);
    expect(messages()).toEqual([]);
    link.offline = true;
    await act(async () => {
      await client.refetchQueries({ type: "active" });
    });
    // Query results reach the components one macrotask later.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(messages()).toEqual([expect.stringContaining("Could not refresh")]);
  });
});
