// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import type { CompiledHistoryEntry, UserSession } from "@weeklyreport/shared";
import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderToReadableStream } from "react-dom/server.edge";
import superjson from "superjson";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieStore: { get: vi.fn<(name: string) => { readonly value: string } | undefined>() },
  headerStore: { get: vi.fn<(name: string) => string | null>() },
}));

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(mocks.cookieStore),
  headers: () => Promise.resolve(mocks.headerStore),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import HeadDashboardPage from "../../../app/(app)/head/dashboard/page";
import HeadReportPage from "../../../app/(app)/head/report/page";
import LeadReportByIdPage from "../../../app/(app)/reporter/report/[reportId]/page";
import LeadReportPage from "../../../app/(app)/reporter/report/page";
import ReportsPage from "../../../app/(app)/reports/page";
import {
  queueActivity,
  queueLeadId,
  queueReport,
  queueReviewRow,
  queueSection,
} from "../../../features/dashboard/model/dashboard-queue.fixtures";
import { LeadReportAssistantStore } from "../../../features/report-pages/ui/lead-report-assistant-store";
import { I18nProvider } from "../../../i18n/provider";
import {
  makeReportSectionFixture,
  makeWeeklyReportFixture,
} from "../../../test-utils/report-section-fixtures";
import { SessionContext } from "../../lib/auth/session-provider";
import { makeQueryClient } from "../../lib/query/query-client";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../lib/trpc/trpc-context";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const PERIOD_START = new Date("2026-05-04T00:00:00.000Z");
const PERIOD_END = new Date("2026-05-10T23:59:59.999Z");

const SESSION: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
};

const SECTION = makeReportSectionFixture({
  reportId: REPORT_ID,
  projects: [
    {
      projectId: "10000000-0000-4000-8000-000000000004",
      projectName: "Payments",
      trafficLight: "green",
      ownedStages: [
        {
          stageId: "10000000-0000-4000-8000-000000000006",
          stageName: "Development",
          sortOrder: 0,
          status: "green",
        },
      ],
      stageSet: [
        {
          stageId: "10000000-0000-4000-8000-000000000006",
          stageName: "Development",
          sortOrder: 0,
        },
      ],
    },
  ],
  items: [
    {
      id: "10000000-0000-4000-8000-000000000007",
      stableId: "10000000-0000-4000-8000-000000000008",
      projectId: "10000000-0000-4000-8000-000000000004",
      activityId: null,
      type: "current",
      text: "Current work for Payments",
      tag: "delivery",
      workflowStatus: "in_progress",
      pausedReason: null,
      carriedOver: false,
      nextStepText: null,
      stageNames: ["Development"],
    },
  ],
});

const WEEKLY = {
  status: "active",
  ...makeWeeklyReportFixture({
    reportId: REPORT_ID,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    periodState: "open",
    periodStatus: "open",
    weekLabel: "Week 19",
    submissionCount: 1,
    totalLeads: 1,
    portfolioOverview: [
      {
        productId: "10000000-0000-4000-8000-000000000004",
        productName: "Payments",
        worstStatus: "green",
        stageCount: 1,
        leadNames: ["Test Lead"],
        leadIds: ["10000000-0000-4000-8000-000000000003"],
      },
    ],
    leadSections: [
      {
        reportId: REPORT_ID,
        status: "submitted",
        submittedAt: new Date("2026-05-08T10:00:00.000Z"),
        projects: [
          {
            projectId: "10000000-0000-4000-8000-000000000004",
            projectName: "Payments",
            trafficLight: "green",
          },
        ],
        items: SECTION.items,
      },
    ],
  }),
};

const COMPILED_ENTRY: CompiledHistoryEntry = {
  reportId: REPORT_ID,
  periodStart: PERIOD_START,
  periodEnd: PERIOD_END,
  publishedAt: new Date("2026-05-11T09:00:00.000Z"),
  archived: false,
  reopened: false,
  publishedByName: "Head User",
  trafficLights: { green: 2, yellow: 0, red: 0, empty: 0 },
  markedWithoutRiskCount: 0,
  itemCount: 2,
  riskCount: 0,
  decisionCount: 1,
  priorityCount: 1,
  sectionCount: 2,
  productCount: 2,
};

const STATUS_OVERVIEW = {
  current: {
    reportId: REPORT_ID,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    section: SECTION,
  },
  predecessor: { availability: "unavailable", reason: "no_predecessor" },
};

interface RecordedFetch {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

function procedurePaths(url: URL): string[] {
  return decodeURIComponent(url.pathname.replace(/^\/trpc\//u, "")).split(",");
}

function requestHref(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : input.toString();
}

function installApi(
  session: UserSession,
  extra: Readonly<Record<string, unknown>>,
): { readonly calls: RecordedFetch[] } {
  const calls: RecordedFetch[] = [];
  const responses: Record<string, unknown> = {
    "auth.me": session,
    "weeklyReport.get": WEEKLY,
    "review.dashboard": [],
    "activity.live": queueActivity([]),
    "reports.getActive": SECTION,
    "reports.myHistory": { items: [], nextCursor: null },
    "leadForm.byPeriod": {
      section: SECTION,
      readOnly: false,
      canRequestReopen: false,
      publishedLineage: { itemStableIds: [], decisionStableIds: [] },
    },
    "leadForm.viewSettings": { unifiedActivityView: false },
    "leadForm.crossAuthors": [],
    "leadForm.statusOverview": STATUS_OVERVIEW,
    "leadForm.openWork": { occurrences: [], nextCursor: null },
    "admin.listReopenRequests": { items: [], nextCursor: null },
    "admin.pendingReopenCount": 0,
    ...extra,
  };
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const href = requestHref(input);
    calls.push({ url: href, init });
    const url = new URL(href, "http://browser.test");
    const procedures = procedurePaths(url);
    return Promise.resolve(
      Response.json(
        procedures.map((procedure) => ({
          result: { data: superjson.serialize(responses[procedure] ?? null) },
        })),
      ),
    );
  });
  return { calls };
}

function sessionState(session: UserSession) {
  return {
    user: {
      id: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
    },
    organization: {
      shortName: "Demo",
      fullName: "Example Software Department",
      timeZone: "Europe/Moscow",
    },
    isLoading: false,
    isAuthenticated: true,
  };
}

type SessionValue = ComponentProps<typeof SessionContext.Provider>["value"];

function withProviders(ui: ReactNode, session: SessionValue) {
  const client = makeQueryClient();
  const proxy = makeTRPCProxy(client);
  return (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionContext.Provider value={session}>
            <LeadReportAssistantStore>{ui}</LeadReportAssistantStore>
          </SessionContext.Provider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

function renderHydrated(ui: ReactNode, session: UserSession): string {
  return renderToStaticMarkup(withProviders(ui, sessionState(session)));
}

// The streaming renderer of the real server: a large part behind Suspense leaves
// it hidden, after its placeholder, and only a script puts it on the page.
async function renderStreamed(ui: ReactNode, session: UserSession): Promise<string> {
  const stream = await renderToReadableStream(withProviders(ui, sessionState(session)));
  await stream.allReady;
  return await new Response(stream).text();
}

function mountHydrated(ui: ReactNode, session: UserSession) {
  return render(withProviders(ui, sessionState(session)));
}

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function calledProcedures(calls: readonly RecordedFetch[]): string[] {
  return calls.flatMap((call) => procedurePaths(new URL(call.url, "http://browser.test")));
}

function repeatedProcedures(
  calls: readonly RecordedFetch[],
  prefetchedCount: number,
  watched: readonly string[],
): string[] {
  const after = calledProcedures(calls.slice(prefetchedCount));
  return after.filter((procedure) => watched.includes(procedure));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("API_URL", "http://api.weeklyreport.test");
  vi.stubEnv("AUTH_DEV_MODE", "false");
  vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
  mocks.cookieStore.get.mockReset();
  mocks.cookieStore.get.mockReturnValue({ value: "reader-jwt" });
  mocks.headerStore.get.mockReset();
  mocks.headerStore.get.mockImplementation((name) =>
    name === "sec-fetch-dest" ? "document" : null,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("first screen server HTML", () => {
  it("renders the lead report main text and sends no duplicate main query", async () => {
    const lead: UserSession = {
      ...SESSION,
      role: "lead",
      email: "lead@example.test",
      userId: "a0000000-0000-4000-8000-000000000002",
    };
    const { calls } = installApi(lead, {});
    const ui = await LeadReportByIdPage({
      params: Promise.resolve({ reportId: REPORT_ID }),
      searchParams: Promise.resolve({}),
    });
    const prefetchedCalls = calls.length;

    const html = renderHydrated(ui, lead);
    expect(html).toContain("Current work for Payments");
    expect(calls).toHaveLength(prefetchedCalls);
  });

  it("puts the lead report on the page at once, not hidden behind its placeholder", async () => {
    const lead: UserSession = { ...SESSION, role: "lead", email: "lead@example.test" };
    installApi(lead, {});
    const html = await renderStreamed(
      await LeadReportByIdPage({
        params: Promise.resolve({ reportId: REPORT_ID }),
        searchParams: Promise.resolve({}),
      }),
      lead,
    );

    const page = new DOMParser().parseFromString(html, "text/html");
    const text = page.querySelector("main")?.textContent;
    expect(text).toContain("Current work for Payments");
    expect(text).not.toContain("Loading editing controls");
    expect(page.querySelector("main textarea")?.closest("[inert]")).toBeTruthy();
    expect(
      page.querySelector(
        "[data-testid='lead-completion-submit'], [data-testid='overview-save-state']",
      ),
    ).not.toBeNull();
    expect(page.querySelectorAll("[hidden][id^='S:']")).toHaveLength(0);
  });

  it("renders the head dashboard main text and sends no duplicate dashboard queries", async () => {
    const { calls } = installApi(SESSION, {
      "review.dashboard": [queueReviewRow(queueLeadId(1), "Alex Lead")],
      "weeklyReport.get": {
        status: "active",
        ...queueReport([queueSection(queueLeadId(1), "Alex Lead", "submitted")]),
      },
      "activity.live": queueActivity(
        [queueLeadId(1)].map((id) => ({
          reportId: REPORT_ID,
          reportSectionId: SECTION.reportSectionId,
          leadId: id,
          leadName: "Alex Lead",
          email: "alex@example.test",
          status: "submitted",
          itemCount: 1,
          riskCount: 0,
          decisionCount: 0,
          priorityCount: 0,
          lastEditAt: null,
          submittedAt: new Date("2026-05-08T10:00:00.000Z"),
        })),
      ),
    });
    const ui = await HeadDashboardPage();
    const prefetchedCalls = calls.length;

    const html = renderHydrated(ui, SESSION);
    expect(html).toContain("Week 29");
    expect(html).toContain("Alex L.");
    expect(calls).toHaveLength(prefetchedCalls);
  });

  it("renders the head report main text and sends no duplicate weekly query", async () => {
    const { calls } = installApi(SESSION, {});
    const ui = await HeadReportPage({
      searchParams: Promise.resolve({}),
    });
    const prefetchedCalls = calls.length;

    const html = renderHydrated(ui, SESSION);
    // The title names the week by its dates.
    expect(html).toContain("May 4–10");
    expect(html).toContain("Payments");
    expect(calls).toHaveLength(prefetchedCalls);
  });

  it("renders the reports history main text and sends no duplicate history query", async () => {
    const { calls } = installApi(SESSION, {
      "reports.compiledHistory": {
        entries: [COMPILED_ENTRY],
        archiveCount: 0,
        completedStreak: 1,
        truncated: false,
      },
    });
    const ui = await ReportsPage();
    const prefetchedCalls = calls.length;

    const html = renderHydrated(ui, SESSION);
    expect(html).toContain("Week 19, May 4–10, 2026");
    expect(html).toContain("Compiled group report history.");
    expect(calls).toHaveLength(prefetchedCalls);
  });
});

describe("first screen client hydration", () => {
  const lead: UserSession = {
    ...SESSION,
    role: "lead",
    email: "lead@example.test",
    userId: "a0000000-0000-4000-8000-000000000002",
  };

  it("does not repeat the lead report prefetched reads", async () => {
    const { calls } = installApi(lead, {});
    const ui = await LeadReportByIdPage({
      params: Promise.resolve({ reportId: REPORT_ID }),
      searchParams: Promise.resolve({}),
    });
    const prefetched = calls.length;
    const view = mountHydrated(ui, lead);
    await settled();
    expect(view.container.textContent).toContain("Current work for Payments");
    expect(
      repeatedProcedures(calls, prefetched, [
        "auth.me",
        "reports.getActive",
        "reports.myHistory",
        "leadForm.viewSettings",
        "leadForm.byPeriod",
        "leadForm.crossAuthors",
        "leadForm.statusOverview",
      ]),
    ).toEqual([]);
  });

  it("does not repeat the head report weekly query", async () => {
    const { calls } = installApi(SESSION, {});
    const ui = await HeadReportPage({ searchParams: Promise.resolve({}) });
    const prefetched = calls.length;
    const view = mountHydrated(ui, SESSION);
    await settled();
    expect(view.container.textContent).toContain("May 4–10");
    expect(repeatedProcedures(calls, prefetched, ["auth.me", "weeklyReport.get"])).toEqual([]);
  });

  it("does not repeat the dashboard reads", async () => {
    const { calls } = installApi(SESSION, {
      "weeklyReport.get": {
        status: "active",
        ...queueReport([queueSection(queueLeadId(1), "Alex Lead", "submitted")]),
      },
    });
    const ui = await HeadDashboardPage();
    const prefetched = calls.length;
    const view = mountHydrated(ui, SESSION);
    await settled();
    expect(view.container.textContent).toContain("Week 29");
    expect(
      repeatedProcedures(calls, prefetched, [
        "auth.me",
        "review.dashboard",
        "weeklyReport.get",
        "activity.live",
      ]),
    ).toEqual([]);
  });

  it("does not repeat the reports history query", async () => {
    const { calls } = installApi(SESSION, {
      "reports.compiledHistory": {
        entries: [COMPILED_ENTRY],
        archiveCount: 0,
        completedStreak: 1,
        truncated: false,
      },
    });
    const ui = await ReportsPage();
    const prefetched = calls.length;
    const view = mountHydrated(ui, SESSION);
    await settled();
    expect(view.container.textContent).toContain("Week 19, May 4–10, 2026");
    expect(repeatedProcedures(calls, prefetched, ["auth.me", "reports.compiledHistory"])).toEqual(
      [],
    );
  });
});

describe("first screen hydration text", () => {
  it("renders the same dashboard text under different reader time zones", async () => {
    const { calls } = installApi(SESSION, {
      "review.dashboard": [queueReviewRow(queueLeadId(1), "Alex Lead")],
      "weeklyReport.get": {
        status: "active",
        ...queueReport([queueSection(queueLeadId(1), "Alex Lead", "submitted")]),
      },
    });
    const ui = await HeadDashboardPage();
    expect(calls.length).toBeGreaterThan(0);
    const previousTimeZone = process.env.TZ;
    try {
      process.env.TZ = "UTC";
      const utc = new DOMParser().parseFromString(renderHydrated(ui, SESSION), "text/html");
      process.env.TZ = "Asia/Jerusalem";
      const local = new DOMParser().parseFromString(renderHydrated(ui, SESSION), "text/html");
      expect(local.body.textContent).toBe(utc.body.textContent);
    } finally {
      if (previousTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimeZone;
    }
  });

  it("renders the same reports history text under different reader time zones", async () => {
    const { calls } = installApi(SESSION, {
      "reports.compiledHistory": {
        entries: [COMPILED_ENTRY],
        archiveCount: 0,
        completedStreak: 1,
        truncated: false,
      },
    });
    const ui = await ReportsPage();
    expect(calls.length).toBeGreaterThan(0);
    const previousTimeZone = process.env.TZ;
    try {
      process.env.TZ = "UTC";
      const utc = new DOMParser().parseFromString(renderHydrated(ui, SESSION), "text/html");
      process.env.TZ = "Asia/Jerusalem";
      const local = new DOMParser().parseFromString(renderHydrated(ui, SESSION), "text/html");
      expect(local.body.textContent).toBe(utc.body.textContent);
      expect(local.querySelector("[title]")?.getAttribute("title")).toBe(
        utc.querySelector("[title]")?.getAttribute("title"),
      );
    } finally {
      if (previousTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimeZone;
    }
  });
});

describe("first screen without usable prefetch", () => {
  it("renders the unauthenticated lead page without prefetching or showing private data", async () => {
    const { calls } = installApi(SESSION, {});
    mocks.cookieStore.get.mockReturnValue(undefined);
    const ui = await LeadReportPage({ searchParams: Promise.resolve({}) });

    expect(calls).toHaveLength(0);
    const html = renderToStaticMarkup(
      withProviders(ui, {
        user: null,
        organization: null,
        isLoading: true,
        isAuthenticated: false,
      }),
    );
    expect(html).toContain("lead-form-skeleton");
    expect(html).not.toContain("Current work for Payments");
  });

  it("keeps rendering the reports screen when auth.me is rejected as expired", async () => {
    const { calls } = installApi(SESSION, { "auth.me": null });
    const ui = await ReportsPage();

    expect(calls.some((call) => call.url.includes("auth.me"))).toBe(true);
    expect(calls.some((call) => call.url.includes("reports.compiledHistory"))).toBe(false);
    const html = renderHydrated(ui, SESSION);
    expect(html).toContain("Loading history");
  });

  it("leaves the head report page usable when the API fails", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("down", { status: 503 })));
    const ui = await HeadReportPage({ searchParams: Promise.resolve({}) });

    const html = renderHydrated(ui, SESSION);
    expect(html).toContain("weekly-report-skeleton");
  });
});
