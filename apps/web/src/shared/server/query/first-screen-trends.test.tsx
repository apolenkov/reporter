// @vitest-environment jsdom

import { QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import type { UserSession } from "@weeklyreport/shared";
import superjson from "superjson";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: "",
  cookieStore: { get: vi.fn<(name: string) => { readonly value: string } | undefined>() },
  headerStore: { get: vi.fn<(name: string) => string | null>() },
}));

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(mocks.cookieStore),
  headers: () => Promise.resolve(mocks.headerStore),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/reports/trends",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(mocks.query),
}));

import TrendsPage from "../../../app/(app)/reports/trends/page";
import { I18nProvider } from "../../../i18n/provider";
import { SessionContext } from "../../lib/auth/session-provider";
import { makeQueryClient } from "../../lib/query/query-client";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../lib/trpc/trpc-context";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const ORGANIZATION = {
  shortName: "Demo",
  fullName: "Example Software Department",
  timeZone: "Europe/Moscow",
};
const SESSION: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
  organization: ORGANIZATION,
};

const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false };
const PREVIOUS_PERIOD = {
  reportId: "10000000-0000-4000-8000-000000000002",
  periodStart: "2026-04-27",
  periodEnd: "2026-05-03",
  omissions: NOTHING_OMITTED,
};
const NEWEST_PERIOD = {
  reportId: REPORT_ID,
  periodStart: "2026-05-04",
  periodEnd: "2026-05-10",
  omissions: NOTHING_OMITTED,
};
const TRENDS_HISTORY = {
  periods: [PREVIOUS_PERIOD, NEWEST_PERIOD],
  rows: [],
  openRisks: [0, 0],
  newRisksWithoutProduct: [0, 0],
};
const TRENDS_COMPARISON = { periodA: PREVIOUS_PERIOD, periodB: NEWEST_PERIOD, rows: [] };

const RESPONSES: Readonly<Record<string, unknown>> = {
  "auth.me": SESSION,
  "analytics.trafficLightHistory": TRENDS_HISTORY,
  "analytics.leadVelocity": [],
  "analytics.periodComparison": TRENDS_COMPARISON,
};

function installApi(): string[] {
  const called: string[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const href = input instanceof Request ? input.url : input.toString();
    const { pathname } = new URL(href, "http://browser.test");
    const procedures = decodeURIComponent(pathname.replace(/^\/trpc\//u, "")).split(",");
    called.push(...procedures);
    const body = procedures.map((procedure) => ({
      result: { data: superjson.serialize(RESPONSES[procedure] ?? null) },
    }));
    return Promise.resolve(Response.json(body));
  });
  return called;
}

beforeEach(() => {
  // 01:30 on Dec 24 in Moscow while UTC still reads Dec 23.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-23T22:30:00.000Z"));
  vi.stubEnv("API_URL", "http://api.weeklyreport.test");
  vi.stubEnv("AUTH_DEV_MODE", "false");
  vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
  mocks.cookieStore.get.mockReturnValue({ value: "reader-jwt" });
  mocks.headerStore.get.mockImplementation((name) =>
    name === "sec-fetch-dest" ? "document" : null,
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("trends first screen", () => {
  it.each([null, "year"])("needs no request from the browser for range %s", async (range) => {
    mocks.query = range === null ? "" : `range=${range}`;
    const called = installApi();
    const ui = await TrendsPage({ searchParams: Promise.resolve(range === null ? {} : { range }) });

    expect(called).toEqual([
      "auth.me",
      "analytics.trafficLightHistory",
      "analytics.leadVelocity",
      "analytics.periodComparison",
    ]);
    const client = makeQueryClient();
    const session = {
      user: { id: SESSION.userId, name: SESSION.name, email: SESSION.email, role: SESSION.role },
      organization: ORGANIZATION,
      isLoading: false,
      isAuthenticated: true,
    };
    const { container } = render(
      <I18nProvider initialLocale="en">
        <QueryClientProvider client={client}>
          <TRPCProxyContext.Provider value={makeTRPCProxy(client)}>
            <SessionContext.Provider value={session}>{ui}</SessionContext.Provider>
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });
    expect(container.textContent).toContain("Apr 27–May 3, 2026");
    expect(called).toHaveLength(4);
    const keys = JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map(({ queryKey }) => queryKey),
    );
    expect(keys).toContain('"periodTo":"2026-12-24"');
    expect(keys).not.toContain('"periodTo":"2026-12-23"');
  });
});
