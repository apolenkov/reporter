// @vitest-environment jsdom

import type { UserSession } from "@weeklyreport/shared";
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

import {
  prefetchAuthMe,
  prefetchDashboardScreen,
  prefetchHeadReportScreen,
  prefetchReporterReportScreen,
  prefetchReportsScreen,
} from "./screen-prefetch";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
  prefetchServerQuery,
  SERVER_PREFETCH_TIMEOUT_MS,
} from "./server-query-context";

const HEAD_SESSION: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: null,
  activeReportSectionId: null,
};

const LEAD_SESSION: UserSession = {
  ...HEAD_SESSION,
  userId: "a0000000-0000-4000-8000-000000000002",
  email: "lead@example.test",
  name: "Lead User",
  role: "lead",
};

const WEEKLY_REPORT = {
  status: "no-period" as const,
};

const ACTIVITY = {
  reportId: null,
  periodStart: null,
  periodEnd: null,
  periodStatus: null,
  rows: [],
};

interface RecordedFetch {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

function procedurePaths(url: URL): string[] {
  const encoded = url.pathname.replace(/^\/trpc\//u, "");
  return decodeURIComponent(encoded).split(",");
}

function requestHref(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function batchBody(
  procedures: readonly string[],
  responses: Readonly<Record<string, unknown>>,
): unknown {
  return procedures.map((procedure) => ({
    result: { data: superjson.serialize(responses[procedure] ?? null) },
  }));
}

function installFetch(responses: Readonly<Record<string, unknown>>): {
  readonly calls: RecordedFetch[];
} {
  const calls: RecordedFetch[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const href = requestHref(input);
    calls.push({ url: href, init });
    const url = new URL(href);
    const procedures = procedurePaths(url);
    return Promise.resolve(
      new Response(JSON.stringify(batchBody(procedures, responses)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });
  return { calls };
}

function requestHeader(name: string): string | null {
  return name === "sec-fetch-dest" ? "document" : null;
}

function forwardedHeader(name: string): string | null {
  if (name === "sec-fetch-dest") return "document";
  if (name === "x-forwarded-for") return "198.51.100.20, 10.0.0.2";
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("API_URL", "http://api.weeklyreport.test");
  vi.stubEnv("AUTH_DEV_MODE", "false");
  vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
  mocks.cookieStore.get.mockReset();
  mocks.cookieStore.get.mockReturnValue({ value: "reader-jwt" });
  mocks.headerStore.get.mockReset();
  mocks.headerStore.get.mockImplementation(requestHeader);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("server prefetch transport", () => {
  it("prefetches dashboard root queries and auth.me from the API without shared caching", async () => {
    const { calls } = installFetch({
      "auth.me": HEAD_SESSION,
      "review.dashboard": [],
      "weeklyReport.get": WEEKLY_REPORT,
      "activity.live": ACTIVITY,
      "admin.listReopenRequests": { items: [], nextCursor: null },
      "admin.pendingReopenCount": { count: 0 },
    });
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;

    await prefetchDashboardScreen(context);
    const state = dehydrateServerQueryClient(context.queryClient);

    const firstCall = calls[0];
    expect(firstCall).toBeDefined();
    if (!firstCall) return;
    expect(procedurePaths(new URL(firstCall.url)).sort()).toEqual(
      expect.arrayContaining(["auth.me"]),
    );
    expect(new Set(calls.flatMap((call) => procedurePaths(new URL(call.url))))).toEqual(
      new Set([
        "auth.me",
        "review.dashboard",
        "weeklyReport.get",
        "activity.live",
        "admin.listReopenRequests",
        "admin.pendingReopenCount",
      ]),
    );
    for (const call of calls) {
      expect(call.url.startsWith("http://api.weeklyreport.test/trpc/")).toBe(true);
      expect(call.init?.cache).toBe("no-store");
      expect(new Headers(call.init?.headers).get("cookie")).toBe("weeklyreport_session=reader-jwt");
    }
    expect(state.queries).toHaveLength(7);
  });

  it("forwards the incoming X-Forwarded-For header to API calls and never invents one", async () => {
    const { calls } = installFetch({ "auth.me": HEAD_SESSION });
    mocks.headerStore.get.mockImplementation(forwardedHeader);
    const forwardedContext = await getServerQueryContext();
    expect(forwardedContext).not.toBeNull();
    if (!forwardedContext) return;
    await prefetchAuthMe(forwardedContext);
    for (const call of calls) {
      expect(new Headers(call.init?.headers).get("x-forwarded-for")).toBe(
        "198.51.100.20, 10.0.0.2",
      );
    }

    mocks.headerStore.get.mockImplementation(requestHeader);
    const plain = installFetch({ "auth.me": HEAD_SESSION });
    const plainContext = await getServerQueryContext();
    expect(plainContext).not.toBeNull();
    if (!plainContext) return;
    await prefetchAuthMe(plainContext);
    for (const call of plain.calls) {
      expect(new Headers(call.init?.headers).has("x-forwarded-for")).toBe(false);
    }
  });

  it("does not prefetch for client navigations or requests without sec-fetch-dest", async () => {
    const { calls } = installFetch({ "auth.me": HEAD_SESSION });
    mocks.headerStore.get.mockReturnValue("empty");
    await expect(getServerQueryContext()).resolves.toBeNull();

    mocks.headerStore.get.mockReturnValue(null);
    await expect(getServerQueryContext()).resolves.toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("reuses one auth.me API answer for repeated prefetches in the same request client", async () => {
    const { calls } = installFetch({ "auth.me": HEAD_SESSION });
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;
    await prefetchAuthMe(context);
    await prefetchAuthMe(context);

    const authMeCalls = calls.flatMap((call) => procedurePaths(new URL(call.url)));
    expect(authMeCalls.filter((procedure) => procedure === "auth.me")).toHaveLength(1);
  });

  it("does not retry auth.me after a failed answer in the same request client", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response("down", { status: 503 })));
    vi.stubGlobal("fetch", fetchMock);
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;
    await prefetchAuthMe(context);
    await prefetchAuthMe(context);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not prefetch without a session cookie when dev auth is off", async () => {
    const { calls } = installFetch({});
    mocks.cookieStore.get.mockReturnValue(undefined);

    await expect(getServerQueryContext()).resolves.toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("does not throw or dehydrate a failing API answer", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("down", { status: 503 })));
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;

    await expect(prefetchAuthMe(context)).resolves.toBeNull();
    await expect(prefetchHeadReportScreen(context)).resolves.toBeUndefined();
    expect(dehydrateServerQueryClient(context.queryClient).queries).toHaveLength(0);
  });

  it("stops waiting for a slow query at the 1.5 s server budget", async () => {
    vi.useFakeTimers();
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;
    const pending = prefetchServerQuery(context, {
      queryKey: ["slow"],
      queryFn: () => new Promise<never>(() => undefined),
    });

    await vi.advanceTimersByTimeAsync(SERVER_PREFETCH_TIMEOUT_MS);
    await expect(pending).resolves.toBeUndefined();
    expect(SERVER_PREFETCH_TIMEOUT_MS).toBe(1500);
    expect(dehydrateServerQueryClient(context.queryClient).queries).toHaveLength(0);
  });

  it("keeps query clients and dehydrated answers isolated per request", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(requestHref(input));
      const procedures = procedurePaths(url);
      const cookie = new Headers(init?.headers).get("cookie");
      const session = cookie?.includes("lead-jwt") ? LEAD_SESSION : HEAD_SESSION;
      return Promise.resolve(
        new Response(
          JSON.stringify(
            batchBody(
              procedures,
              Object.fromEntries(procedures.map((procedure) => [procedure, session])),
            ),
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    mocks.cookieStore.get.mockReturnValue({ value: "head-jwt" });
    const headContext = await getServerQueryContext();
    mocks.cookieStore.get.mockReturnValue({ value: "lead-jwt" });
    const leadContext = await getServerQueryContext();
    expect(headContext).not.toBeNull();
    expect(leadContext).not.toBeNull();
    if (!headContext || !leadContext) return;
    expect(headContext.queryClient).not.toBe(leadContext.queryClient);

    await Promise.all([prefetchAuthMe(headContext), prefetchAuthMe(leadContext)]);
    const headState = JSON.stringify(dehydrateServerQueryClient(headContext.queryClient));
    const leadState = JSON.stringify(dehydrateServerQueryClient(leadContext.queryClient));

    expect(headState).toContain("head@example.test");
    expect(headState).not.toContain("lead@example.test");
    expect(leadState).toContain("lead@example.test");
    expect(leadState).not.toContain("head@example.test");
  });

  it("dehydrates each query at most once across nested boundaries", async () => {
    installFetch({ "auth.me": HEAD_SESSION });
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;
    await prefetchAuthMe(context);

    expect(dehydrateServerQueryClient(context.queryClient).queries).toHaveLength(1);
    expect(dehydrateServerQueryClient(context.queryClient).queries).toHaveLength(0);
  });
});

describe("screen prefetch main queries", () => {
  it("prefetches the lead overview reads and keeps each procedure to one call", async () => {
    const { calls } = installFetch({
      "auth.me": LEAD_SESSION,
      "reports.getActive": { reportId: "10000000-0000-4000-8000-000000000001" },
      "reports.myHistory": { items: [], nextCursor: null },
      "leadForm.viewSettings": { unifiedActivityView: false },
      "leadForm.byPeriod": { section: {} },
      "leadForm.crossAuthors": [],
      "leadForm.statusOverview": { current: {}, predecessor: {} },
    });
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;

    await prefetchReporterReportScreen(context, {
      reportId: "10000000-0000-4000-8000-000000000001",
      mode: "overview",
    });
    const procedures = calls.flatMap((call) => procedurePaths(new URL(call.url)));
    expect(procedures).toHaveLength(new Set(procedures).size);
    expect(new Set(procedures)).toEqual(
      new Set([
        "auth.me",
        "reports.getActive",
        "reports.myHistory",
        "leadForm.viewSettings",
        "leadForm.byPeriod",
        "leadForm.crossAuthors",
        "leadForm.statusOverview",
      ]),
    );
  });

  it("does not prefetch protected screen reads when auth fails or the role is excluded", async () => {
    const { calls } = installFetch({
      "auth.me": LEAD_SESSION,
      "weeklyReport.get": WEEKLY_REPORT,
      "review.dashboard": [],
      "activity.live": ACTIVITY,
      "reports.getActive": { reportId: "10000000-0000-4000-8000-000000000001" },
    });
    const leadContext = await getServerQueryContext();
    expect(leadContext).not.toBeNull();
    if (!leadContext) return;
    await prefetchDashboardScreen(leadContext);
    expect(calls.flatMap((call) => procedurePaths(new URL(call.url)))).toEqual(["auth.me"]);

    const expiredFetch = installFetch({
      "auth.me": null,
      "reports.getActive": { reportId: "10000000-0000-4000-8000-000000000001" },
    });
    const expiredContext = await getServerQueryContext();
    expect(expiredContext).not.toBeNull();
    if (!expiredContext) return;
    await prefetchReporterReportScreen(expiredContext, {
      reportId: "10000000-0000-4000-8000-000000000001",
      mode: "overview",
    });
    expect(expiredFetch.calls.flatMap((call) => procedurePaths(new URL(call.url)))).toEqual([
      "auth.me",
    ]);
  });

  it("starts the lead report base and target reads in parallel when the report id is known", async () => {
    const gate = Promise.withResolvers<undefined>();
    const seen = new Set<string>();
    const reportId = "10000000-0000-4000-8000-000000000001";
    const responses: Readonly<Record<string, unknown>> = {
      "auth.me": LEAD_SESSION,
      "reports.getActive": { reportId },
      "reports.myHistory": { items: [], nextCursor: null },
      "leadForm.viewSettings": { unifiedActivityView: false },
      "leadForm.byPeriod": { section: {} },
      "leadForm.crossAuthors": [],
      "leadForm.statusOverview": { current: {}, predecessor: {} },
    };
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const procedures = procedurePaths(new URL(requestHref(input)));
      for (const procedure of procedures) seen.add(procedure);
      const immediate = procedures.every((procedure) => procedure === "auth.me");
      const respond = () =>
        new Response(JSON.stringify(batchBody(procedures, responses)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      return immediate ? Promise.resolve(respond()) : gate.promise.then(respond);
    });
    const context = await getServerQueryContext();
    expect(context).not.toBeNull();
    if (!context) return;

    const prefetch = prefetchReporterReportScreen(context, { reportId });
    await vi.waitFor(() => {
      expect(new Set(seen)).toEqual(
        new Set([
          "auth.me",
          "reports.getActive",
          "reports.myHistory",
          "leadForm.viewSettings",
          "leadForm.byPeriod",
          "leadForm.crossAuthors",
          "leadForm.statusOverview",
        ]),
      );
    });
    gate.resolve(undefined);
    await prefetch;
  });

  it("prefetches the role-specific reports history query", async () => {
    installFetch({ "auth.me": LEAD_SESSION, "reports.myHistory": { items: [], nextCursor: null } });
    const leadContext = await getServerQueryContext();
    expect(leadContext).not.toBeNull();
    if (!leadContext) return;
    await prefetchReportsScreen(leadContext);
    const leadKeys = dehydrateServerQueryClient(leadContext.queryClient).queries.map(
      (query) => query.queryKey,
    );
    expect(JSON.stringify(leadKeys)).toContain('["reports","myHistory"]');

    const headFetch = installFetch({
      "auth.me": HEAD_SESSION,
      "reports.compiledHistory": {
        entries: [],
        archiveCount: 0,
        completedStreak: 0,
        truncated: false,
      },
    });
    const headContext = await getServerQueryContext();
    expect(headContext).not.toBeNull();
    if (!headContext) return;
    await prefetchReportsScreen(headContext);
    const headKeys = dehydrateServerQueryClient(headContext.queryClient).queries.map(
      (query) => query.queryKey,
    );
    expect(JSON.stringify(headKeys)).toContain('["reports","compiledHistory"]');
    expect(headFetch.calls.some((call) => call.url.includes("reports.compiledHistory"))).toBe(true);
  });
});
