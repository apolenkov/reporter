// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { dehydrate, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import superjson from "superjson";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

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
import LeadReportByIdPage from "../../../app/(app)/reporter/report/[reportId]/page";
import {
  queueActivity,
  queueActivityRow,
  queueLeadId,
  queueReport,
  queueReviewRow,
  queueSection,
} from "../../../features/dashboard/model/dashboard-queue.fixtures";
import { resetLandingEntryFocus } from "../../../features/report-pages/ui/lead/shell/retained-record-copy-form/use-landing-entry-focus";
import { LeadReportAssistantStore } from "../../../features/report-pages/ui/lead-report-assistant-store";
import { I18nProvider } from "../../../i18n/provider";
import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { SessionProvider } from "../../lib/auth/session-provider";
import { makeQueryClient } from "../../lib/query/query-client";
import { ServerQueryHydrationBoundary } from "../../lib/query/server-hydration-boundary";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../lib/trpc/trpc-context";
import { LeadReportNavBar } from "../../ui/navigation/nav-links/lead-report-nav-bar";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const HEAD: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
};
const LEAD: UserSession = {
  ...HEAD,
  userId: "a0000000-0000-4000-8000-000000000002",
  email: "lead@example.test",
  name: "Lead User",
  role: "lead",
};

const SECTION: ReportSectionReadModel = makeReportSectionFixture({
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

const PERIOD_START = new Date("2026-05-04T00:00:00.000Z");
const PERIOD_END = new Date("2026-05-10T23:59:59.999Z");
const LEAD_RESPONSES = {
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
  "leadForm.statusOverview": {
    current: {
      reportId: REPORT_ID,
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      section: SECTION,
    },
    predecessor: { availability: "unavailable", reason: "no_predecessor" },
  },
  "leadForm.openWork": { occurrences: [], nextCursor: null },
  "admin.listReopenRequests": { items: [], nextCursor: null },
  "admin.pendingReopenCount": 0,
};

function dashboardResponses(auth: UserSession): Readonly<Record<string, unknown>> {
  const leadId = queueLeadId(1);
  return {
    "auth.me": auth,
    "review.dashboard": [queueReviewRow(leadId, "Alex Lead")],
    "weeklyReport.get": {
      status: "active",
      ...queueReport([queueSection(leadId, "Alex Lead", "submitted")]),
    },
    "activity.live": queueActivity([
      queueActivityRow(leadId, "Alex Lead", { status: "submitted" }),
    ]),
    "admin.listReopenRequests": { items: [], nextCursor: null },
    "admin.pendingReopenCount": 0,
  };
}

function leadResponses(auth: UserSession): Readonly<Record<string, unknown>> {
  return { "auth.me": auth, ...LEAD_RESPONSES };
}

function submittedLeadResponses(): Readonly<Record<string, unknown>> {
  const section = {
    ...SECTION,
    status: "submitted",
    submittedAt: new Date("2026-05-08T10:00:00.000Z"),
  };
  const overview = LEAD_RESPONSES["leadForm.statusOverview"];
  return {
    ...leadResponses(LEAD),
    "reports.getActive": section,
    "leadForm.byPeriod": { ...LEAD_RESPONSES["leadForm.byPeriod"], section, readOnly: true },
    "leadForm.statusOverview": { ...overview, current: { ...overview.current, section } },
  };
}

function procedurePaths(url: URL): string[] {
  return decodeURIComponent(url.pathname.replace(/^\/trpc\//u, "")).split(",");
}

function requestHref(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function installApi(responses: Readonly<Record<string, unknown>>): {
  readonly calls: RecordedFetch[];
} {
  const calls: RecordedFetch[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const href = requestHref(input);
    calls.push({ url: href });
    const procedures = procedurePaths(new URL(href, "http://browser.test"));
    return Promise.resolve(
      new Response(
        JSON.stringify(
          procedures.map((procedure) => ({
            result: { data: superjson.serialize(responses[procedure] ?? null) },
          })),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  });
  return { calls };
}

interface RecordedFetch {
  readonly url: string;
}

function layoutState(session: UserSession) {
  const server = makeQueryClient();
  const proxy = makeTRPCProxy(server);
  server.setQueryData(proxy.auth.me.queryOptions().queryKey, session);
  return dehydrate(server);
}

interface TreeSide {
  readonly client: ReturnType<typeof makeQueryClient>;
  readonly authState: ReturnType<typeof layoutState>;
}

function appTree(ui: ReactNode, session: UserSession, { client, authState }: TreeSide) {
  const proxy = makeTRPCProxy(client);
  return (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <ServerQueryHydrationBoundary state={authState} ownerUserId={session.userId}>
            <SessionProvider>
              <LeadReportAssistantStore>
                <LeadReportNavBar />
                {ui}
              </LeadReportAssistantStore>
            </SessionProvider>
          </ServerQueryHydrationBoundary>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function repeatedProcedures(
  calls: readonly RecordedFetch[],
  prefetchedCount: number,
  watched: readonly string[],
): string[] {
  return calls
    .slice(prefetchedCount)
    .flatMap((call) => procedurePaths(new URL(call.url, "http://browser.test")))
    .filter((procedure) => watched.includes(procedure));
}

async function expectCleanHydration(input: {
  readonly loadUi: () => Promise<ReactNode>;
  readonly session: UserSession;
  readonly responses: Readonly<Record<string, unknown>>;
  readonly watched: readonly string[];
  readonly expectedText: string;
  readonly expectedHtml?: string;
  readonly expectPage?: (container: HTMLElement) => void;
}): Promise<void> {
  const { calls } = installApi(input.responses);
  const ui = await input.loadUi();
  const prefetched = calls.length;
  expect(prefetched).toBeGreaterThan(0);

  const authState = layoutState(input.session);
  const serverClient = makeQueryClient();
  const html = renderToString(appTree(ui, input.session, { client: serverClient, authState }));
  expect(html).toContain(input.expectedText);
  expect(html).toContain(input.expectedHtml ?? "");

  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  const errors: unknown[] = [];
  const errorSpy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });
  const warnSpy = vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });
  const recoverable: unknown[] = [];
  const browserClient = makeQueryClient();
  let root: Root | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(
        container,
        appTree(ui, input.session, { client: browserClient, authState }),
        {
          onRecoverableError: (error) => {
            recoverable.push(error);
          },
        },
      );
      await Promise.resolve();
    });
    await settle();

    expect(recoverable).toEqual([]);
    expect(errors).toEqual([]);
    expect(container.textContent).toContain(input.expectedText);
    expect(repeatedProcedures(calls, prefetched, input.watched)).toEqual([]);
    input.expectPage?.(container);
  } finally {
    root?.unmount();
    container.remove();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  }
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
});

describe("first screen real hydration", () => {
  it("hydrates the head dashboard without React warnings or repeated prefetched requests", async () => {
    await expectCleanHydration({
      loadUi: () => HeadDashboardPage(),
      session: HEAD,
      responses: dashboardResponses(HEAD),
      watched: ["auth.me", "review.dashboard", "weeklyReport.get", "activity.live"],
      expectedText: "Alex L.",
    });
  });

  it("hydrates the lead report without React warnings or repeated prefetched requests", async () => {
    await expectCleanHydration({
      loadUi: () =>
        LeadReportByIdPage({
          params: Promise.resolve({ reportId: REPORT_ID }),
          searchParams: Promise.resolve({}),
        }),
      session: LEAD,
      responses: leadResponses(LEAD),
      watched: [
        "auth.me",
        "reports.getActive",
        "reports.myHistory",
        "leadForm.viewSettings",
        "leadForm.byPeriod",
        "leadForm.crossAuthors",
        "leadForm.statusOverview",
      ],
      expectedText: "Current work for Payments",
      // The menu of the layout reads the same query first; the header must not wait for it.
      expectedHtml: "data-report-heading",
      expectPage: (container) => {
        const entry = container.querySelector("main textarea");
        expect(entry).not.toBeNull();
        expect(entry?.closest("[inert]")).toBeNull();
      },
    });
  });

  it("puts the focus on the heading of a submitted report once the form takes input", async () => {
    resetLandingEntryFocus();
    // jsdom does not apply inert; a browser gives no focus inside it.
    const refuseInert = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && target.closest("[inert]")) target.blur();
    };
    document.addEventListener("focusin", refuseInert);
    onTestFinished(() => {
      document.removeEventListener("focusin", refuseInert);
    });
    await expectCleanHydration({
      loadUi: () =>
        LeadReportByIdPage({
          params: Promise.resolve({ reportId: REPORT_ID }),
          searchParams: Promise.resolve({}),
        }),
      session: LEAD,
      responses: submittedLeadResponses(),
      watched: ["leadForm.byPeriod", "reports.getActive"],
      expectedText: "Current work for Payments",
      // The menu of the layout reads the same query first; the header must not wait for it.
      expectedHtml: "data-report-heading",
      expectPage: (container) => {
        expect(document.activeElement).toBe(container.querySelector("[data-report-heading]"));
      },
    });
  });
});
