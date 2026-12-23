// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { dehydrate, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";
import type { ReactNode } from "react";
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
  usePathname: () => "/reporter/report",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import LeadReportByIdPage from "../../../app/(app)/reporter/report/[reportId]/page";
import { LeadReportAssistantStore } from "../../../features/report-pages/ui/lead-report-assistant-store";
import { I18nProvider } from "../../../i18n/provider";
import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { SessionProvider } from "../../lib/auth/session-provider";
import { makeQueryClient } from "../../lib/query/query-client";
import { ServerQueryHydrationBoundary } from "../../lib/query/server-hydration-boundary";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../lib/trpc/trpc-context";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const PERIOD_START = new Date("2026-05-04T00:00:00.000Z");
const PERIOD_END = new Date("2026-05-10T23:59:59.999Z");
const A_TEXT = "Private draft of lead A";

const LEAD_A: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000002",
  email: "lead-a@example.test",
  name: "Lead A",
  role: "lead",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
};

const LEAD_B: UserSession = {
  ...LEAD_A,
  userId: "a0000000-0000-4000-8000-000000000003",
  email: "lead-b@example.test",
  name: "Lead B",
};

const SECTION: ReportSectionReadModel = makeReportSectionFixture({
  reportId: REPORT_ID,
  items: [
    {
      id: "10000000-0000-4000-8000-000000000007",
      stableId: "10000000-0000-4000-8000-000000000008",
      projectId: "10000000-0000-4000-8000-000000000004",
      activityId: null,
      type: "current",
      text: A_TEXT,
      tag: "delivery",
      workflowStatus: "in_progress",
      pausedReason: null,
      carriedOver: false,
      nextStepText: null,
      stageNames: ["Development"],
    },
  ],
});

const STATUS_OVERVIEW = {
  current: {
    reportId: REPORT_ID,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    section: SECTION,
  },
  predecessor: { availability: "unavailable", reason: "no_predecessor" },
};

const A_RESPONSES: Readonly<Record<string, unknown>> = {
  "reports.getActive": SECTION,
  "reports.myHistory": { items: [], nextCursor: null },
  "leadForm.viewSettings": { unifiedActivityView: false },
  "leadForm.byPeriod": {
    section: SECTION,
    readOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
  },
  "leadForm.crossAuthors": [],
  "leadForm.statusOverview": STATUS_OVERVIEW,
  "leadForm.openWork": { occurrences: [], nextCursor: null },
  "admin.listReopenRequests": { items: [], nextCursor: null },
  "admin.pendingReopenCount": 0,
};

function procedurePaths(url: URL): string[] {
  return decodeURIComponent(url.pathname.replace(/^\/trpc\//u, "")).split(",");
}

function requestHref(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function installApi(state: { session: UserSession }): void {
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url = new URL(requestHref(input), "http://browser.test");
    const procedures = procedurePaths(url);
    if (procedures.every((procedure) => procedure === "auth.me")) {
      return Promise.resolve(
        new Response(
          JSON.stringify(
            procedures.map(() => ({
              result: { data: superjson.serialize(state.session) },
            })),
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    }
    if (state.session.userId !== LEAD_A.userId) {
      return Promise.resolve(new Response("not found", { status: 404 }));
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(
          procedures.map((procedure) => ({
            result: { data: superjson.serialize(A_RESPONSES[procedure] ?? null) },
          })),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  });
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function pageWithHydratedLayout(ui: ReactNode, client: ReturnType<typeof makeQueryClient>) {
  const layoutServer = makeQueryClient();
  const layoutProxy = makeTRPCProxy(layoutServer);
  layoutServer.setQueryData(layoutProxy.auth.me.queryOptions().queryKey, LEAD_A);
  const layoutState = dehydrate(layoutServer);
  const proxy = makeTRPCProxy(client);
  return (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <ServerQueryHydrationBoundary state={layoutState} ownerUserId={LEAD_A.userId}>
            <SessionProvider>
              <LeadReportAssistantStore>{ui}</LeadReportAssistantStore>
            </SessionProvider>
          </ServerQueryHydrationBoundary>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("API_URL", "http://api.weeklyreport.test");
  vi.stubEnv("AUTH_DEV_MODE", "false");
  vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
  mocks.cookieStore.get.mockReset();
  mocks.cookieStore.get.mockReturnValue({ value: "lead-a-jwt" });
  mocks.headerStore.get.mockReset();
  mocks.headerStore.get.mockImplementation((name) =>
    name === "sec-fetch-dest" ? "document" : null,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("first screen after the signed-in user changes", () => {
  it("does not hydrate or keep lead A's private data after auth.me switches to lead B", async () => {
    const state = { session: LEAD_A };
    installApi(state);
    const ui = await LeadReportByIdPage({
      params: Promise.resolve({ reportId: REPORT_ID }),
      searchParams: Promise.resolve({}),
    });
    const client = makeQueryClient();
    const proxy = makeTRPCProxy(client);

    render(pageWithHydratedLayout(ui, client));
    await settle();
    expect(screen.getAllByText(A_TEXT).length).toBeGreaterThan(0);
    expect(client.getQueryData(proxy.reports.getActive.queryOptions().queryKey)).toBeDefined();

    const headKey = [["weeklyReport", "get"], { type: "query" }];
    client.setQueryData(headKey, { openedBy: LEAD_A.userId });

    state.session = LEAD_B;
    await act(async () => {
      await client.invalidateQueries({ queryKey: [["auth", "me"]] });
    });
    await settle();
    await settle();

    expect(screen.queryByText(A_TEXT)).not.toBeInTheDocument();
    expect(client.getQueryData(proxy.reports.getActive.queryOptions().queryKey)).toBeUndefined();
    expect(
      client.getQueryData(proxy.leadForm.byPeriod.queryOptions({ reportId: REPORT_ID }).queryKey),
    ).toBeUndefined();
    expect(
      client.getQueryData(proxy.reports.myHistory.queryOptions({ limit: 50 }).queryKey),
    ).toBeUndefined();
    expect(
      client.getQueryData(
        proxy.leadForm.statusOverview.queryOptions({ reportId: REPORT_ID }).queryKey,
      ),
    ).toBeUndefined();
    expect(client.getQueryData(headKey)).toBeUndefined();
    expect(client.getQueryData(proxy.auth.me.queryOptions().queryKey)?.userId).toBe(LEAD_B.userId);
    const leaked = client
      .getQueryCache()
      .getAll()
      .filter((query) => JSON.stringify(query.state.data ?? null).includes(A_TEXT));
    expect(leaked).toEqual([]);
  });
});
