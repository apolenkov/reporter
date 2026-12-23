// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClientProvider } from "@tanstack/react-query";
import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
  redirect: (address: string) => {
    throw new Error(address);
  },
  usePathname: () => "/reporter/report",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import LeadReportPage from "../../../app/(app)/reporter/report/page";
import { I18nProvider } from "../../../i18n/provider";
import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { SessionContext } from "../../lib/auth/session-provider";
import { makeQueryClient } from "../../lib/query/query-client";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../lib/trpc/trpc-context";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const LEAD_TEXT = "Current work for Payments";

const LEAD: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000002",
  email: "lead@example.test",
  name: "Lead User",
  role: "lead",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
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
      text: LEAD_TEXT,
      tag: "delivery",
      workflowStatus: "in_progress",
      pausedReason: null,
      carriedOver: false,
      nextStepText: null,
      stageNames: ["Development"],
    },
  ],
});

const RESPONSES: Readonly<Record<string, unknown>> = {
  "auth.me": LEAD,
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
      periodStart: new Date("2026-05-04T00:00:00.000Z"),
      periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      section: SECTION,
    },
    predecessor: { availability: "unavailable", reason: "no_predecessor" },
  },
  "leadForm.openWork": { occurrences: [], nextCursor: null },
  "admin.listReopenRequests": { items: [], nextCursor: null },
  "admin.pendingReopenCount": 0,
};

const FAILED = Symbol("failed");

interface RecordedFetch {
  readonly url: string;
}

function procedurePaths(url: URL): string[] {
  return decodeURIComponent(url.pathname.replace(/^\/trpc\//u, "")).split(",");
}

function requestHref(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function installLeadApi(answers = RESPONSES): { readonly calls: RecordedFetch[] } {
  const calls: RecordedFetch[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const href = requestHref(input);
    calls.push({ url: href });
    const url = new URL(href, "http://browser.test");
    const procedures = procedurePaths(url);
    return Promise.resolve(
      new Response(
        JSON.stringify(
          procedures.map((procedure) =>
            answers[procedure] === FAILED
              ? {
                  error: superjson.serialize({
                    message: "Failed",
                    code: -32_603,
                    data: { httpStatus: 500 },
                  }),
                }
              : { result: { data: superjson.serialize(answers[procedure] ?? null) } },
          ),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  });
  return { calls };
}

function sessionState() {
  return {
    user: { id: LEAD.userId, name: LEAD.name, email: LEAD.email, role: LEAD.role },
    organization: {
      shortName: "Demo",
      fullName: "Example Software Department",
      timeZone: "Europe/Moscow",
    },
    isLoading: false,
    isAuthenticated: true,
  };
}

function hydratedTree(ui: ReactNode, client: ReturnType<typeof makeQueryClient>) {
  const proxy = makeTRPCProxy(client);
  return (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionContext.Provider value={sessionState()}>{ui}</SessionContext.Provider>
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
  mocks.cookieStore.get.mockReturnValue({ value: "lead-jwt" });
  mocks.headerStore.get.mockReset();
  mocks.headerStore.get.mockImplementation((name) =>
    name === "sec-fetch-dest" ? "document" : null,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("first screen prefetch navigation scope", () => {
  it("skips prefetch when sec-fetch-dest is absent or not document", async () => {
    const { calls } = installLeadApi();
    mocks.headerStore.get.mockReturnValue("empty");
    const ui = await LeadReportPage({ searchParams: Promise.resolve({}) });
    expect(calls).toHaveLength(0);
    expect(renderToStaticMarkup(hydratedTree(ui, makeQueryClient()))).not.toContain(LEAD_TEXT);

    mocks.headerStore.get.mockReturnValue(null);
    const missingHeaderUi = await LeadReportPage({ searchParams: Promise.resolve({}) });
    expect(calls).toHaveLength(0);
    expect(renderToStaticMarkup(hydratedTree(missingHeaderUi, makeQueryClient()))).not.toContain(
      LEAD_TEXT,
    );
  });

  it("sends a lead who opens the entry address to the open week on the server", async () => {
    const { calls } = installLeadApi();
    const open = LeadReportPage({
      searchParams: Promise.resolve({ mode: "slides", authorId: LEAD.userId, other: "dropped" }),
    });

    await expect(open).rejects.toThrow(
      `/reporter/report/${REPORT_ID}?authorId=${LEAD.userId}&mode=slides`,
    );
    const procedures = calls.flatMap((call) =>
      procedurePaths(new URL(call.url, "http://browser.test")),
    );
    expect(procedures).toEqual(["auth.me", "reports.getActive"]);
  });

  it.each([
    ["has no open week", null],
    ["cannot read the open week", FAILED],
  ])("prepares the entry screen once when the lead %s", async (_, active) => {
    const { calls } = installLeadApi({ ...RESPONSES, "reports.getActive": active });
    await LeadReportPage({ searchParams: Promise.resolve({}) });

    const procedures = calls.flatMap((call) =>
      procedurePaths(new URL(call.url, "http://browser.test")),
    );
    expect(procedures).toEqual([
      "auth.me",
      "reports.getActive",
      "reports.myHistory",
      "leadForm.viewSettings",
    ]);
  });

  it("does not look for an open week for a reader who is not a lead", async () => {
    const { calls } = installLeadApi({ ...RESPONSES, "auth.me": { ...LEAD, role: "head" } });
    await LeadReportPage({ searchParams: Promise.resolve({}) });

    expect(
      calls.flatMap((call) => procedurePaths(new URL(call.url, "http://browser.test"))),
    ).toEqual(["auth.me"]);
  });
});
