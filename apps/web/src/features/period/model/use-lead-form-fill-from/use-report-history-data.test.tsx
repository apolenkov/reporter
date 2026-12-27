import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { compiledHistoryResultSchema, myHistoryEntrySchema, type Role } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import superjson from "superjson";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ReportsPageClient as ReportsPage } from "../../../../app/(app)/reports/reports-page-client";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { makeTRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const clients: QueryClient[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => {
    client.clear();
  });
  vi.unstubAllGlobals();
});

function historyEntry(index: number) {
  const suffix = String(index).padStart(12, "0");
  return myHistoryEntrySchema.parse({
    sectionId: `00000000-0000-4001-8000-${suffix}`,
    reportId: `00000000-0000-4002-8000-${suffix}`,
    periodStart: new Date("2026-05-11T00:00:00.000Z"),
    periodEnd: new Date("2026-05-17T23:59:59.999Z"),
    deadline: null,
    reportStatus: "draft",
    sectionStatus: "submitted",
    archived: false,
    submittedAt: new Date("2026-05-15T09:00:00.000Z"),
    publishedAt: null,
    itemCount: 1,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    productCount: 1,
    trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
  });
}

function compiledResult() {
  const entry = historyEntry(1);
  return compiledHistoryResultSchema.parse({
    entries: [
      {
        reportId: entry.reportId,
        periodStart: entry.periodStart,
        periodEnd: entry.periodEnd,
        publishedAt: new Date("2026-05-18T09:00:00.000Z"),
        archived: false,
        reopened: false,
        publishedByName: "Head",
        trafficLights: entry.trafficLights,
        itemCount: 1,
        riskCount: 0,
        decisionCount: 0,
        priorityCount: 0,
        productCount: 1,
        sectionCount: 1,
      },
    ],
    archiveCount: 0,
    completedStreak: 1,
    truncated: false,
    organizationTimeZone: "UTC",
  });
}

function response(data: unknown): Response {
  return new Response(JSON.stringify([{ result: { data: superjson.serialize(data) } }]), {
    headers: { "content-type": "application/json" },
    status: 200,
  });
}

interface HistoryRequest {
  readonly procedure: string;
  readonly input: unknown;
}
const batchInput = z.record(z.string(), z.object({ json: z.unknown() }));

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function renderHistory(
  role: Role,
  reply: (request: HistoryRequest, requestNumber: number) => Promise<Response>,
) {
  const requests: HistoryRequest[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const href = requestUrl(input);
    const url = new URL(href, "http://localhost");
    const request = {
      procedure: decodeURIComponent(url.pathname).replace("/trpc/", ""),
      input: batchInput.parse(JSON.parse(url.searchParams.get("input") ?? "{}"))["0"]?.json,
    };
    requests.push(request);
    return reply(request, requests.length);
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(client);
  const proxy = makeTRPCProxy(client);
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <SessionContext.Provider
          value={{
            user: {
              id: "11111111-1111-4111-8111-111111111111",
              name: "History reader",
              email: "reader@example.test",
              role,
            },
            organization: null,
            isAuthenticated: true,
            isLoading: false,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    );
  }
  return { ...render(<ReportsPage />, { wrapper: Wrapper }), requests, client };
}

interface WeekArgs {
  readonly index: number;
  readonly monday: string;
  readonly sunday: string;
  readonly archived?: boolean;
}

describe("ReportsPage history streak", () => {
  const week = (args: WeekArgs) => ({
    ...historyEntry(args.index),
    periodStart: new Date(`${args.monday}T00:00:00.000Z`),
    periodEnd: new Date(`${args.sunday}T23:59:59.999Z`),
    archived: args.archived ?? false,
  });

  it("counts a lead's archived weeks, ends at a missing week and ignores the archive switch", async () => {
    const items = [
      week({ index: 1, monday: "2026-05-18", sunday: "2026-05-24" }),
      week({ index: 2, monday: "2026-05-11", sunday: "2026-05-17" }),
      week({ index: 3, monday: "2026-05-04", sunday: "2026-05-10", archived: true }),
      // The week of April 27 has no report.
      week({ index: 4, monday: "2026-04-20", sunday: "2026-04-26", archived: true }),
    ];
    renderHistory("lead", () => Promise.resolve(response({ items, nextCursor: null })));

    expect(
      await screen.findByText(/Submitted 3 weeks in a row. Archived weeks count too./),
    ).toBeVisible();
    fireEvent.click(screen.getByLabelText("Show archived reports (2)"));
    expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(4);
    expect(screen.getByText(/Submitted 3 weeks in a row./)).toBeVisible();
  });

  it("ends a lead's streak at a reopened week, even when it is submitted again", async () => {
    const items = [
      week({ index: 1, monday: "2026-05-18", sunday: "2026-05-24" }),
      week({ index: 2, monday: "2026-05-11", sunday: "2026-05-17" }),
      { ...week({ index: 3, monday: "2026-05-04", sunday: "2026-05-10" }), reopened: true },
      week({ index: 4, monday: "2026-04-27", sunday: "2026-05-03" }),
    ];
    renderHistory("lead", () => Promise.resolve(response({ items, nextCursor: null })));

    expect(await screen.findByText(/Submitted 2 weeks in a row./)).toBeVisible();
  });

  it("keeps compiled history without a personal regularity line", async () => {
    renderHistory("head", () =>
      Promise.resolve(response({ ...compiledResult(), completedStreak: 6 })),
    );

    expect(await screen.findByTestId("history-panel-list")).toBeVisible();
    expect(screen.queryByText(/Completed 6 weeks in a row/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Weeks submitted/)).not.toBeInTheDocument();
  });
});

describe("ReportsPage history recovery", () => {
  it("does not disclose a disabled compiled cache window in Lead personal history", async () => {
    const { client, requests } = renderHistory("lead", () =>
      Promise.resolve(response({ items: [historyEntry(1)], nextCursor: null })),
    );
    await screen.findByTestId("history-panel-list");
    const compiledKey = makeTRPCProxy(client).reports.compiledHistory.queryKey({
      includeArchive: false,
    });
    const cachedCompiled = {
      ...compiledResult(),
      archiveCount: 101,
      truncated: true,
    };

    await act(() => Promise.resolve(client.setQueryData(compiledKey, cachedCompiled)));

    expect(client.getQueryData(compiledKey)).toEqual(cachedCompiled);
    expect(screen.queryByText("Showing the latest 100 periods.")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(1);
    expect(requests.map((request) => request.procedure)).toEqual(["reports.myHistory"]);
  });

  it.each(["lead", "head", "viewer"] as const)(
    "recovers a failed initial %s history without claiming an empty result",
    async (role) => {
      const result =
        role === "lead" ? { items: [historyEntry(1)], nextCursor: null } : compiledResult();
      // Callback arguments are positional; the unused one keeps its slot.
      const { requests } = renderHistory(role, (_request, count) =>
        count === 1
          ? Promise.reject(new Error("History backend unavailable"))
          : Promise.resolve(response(result)),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent("History could not be loaded.");
      expect(screen.queryByTestId("history-empty-state")).not.toBeInTheDocument();
      expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Retry history" }));
      await waitFor(() => {
        expect(screen.getByTestId("history-panel-list")).toBeInTheDocument();
      });
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      const procedure = role === "lead" ? "reports.myHistory" : "reports.compiledHistory";
      expect(requests.map((request) => request.procedure)).toEqual([procedure, procedure]);
      expect(requests[1]?.input).toEqual(
        role === "lead" ? { limit: 50, direction: "forward" } : { includeArchive: false },
      );
    },
  );

  it("keeps loaded rows after a failed next page and retries only on request", async () => {
    const nextPage = Promise.withResolvers<Response>();
    let allowRetry = false;
    // Callback arguments are positional; the unused one keeps its slot.
    const { requests, rerender } = renderHistory("lead", (_request, count) => {
      if (count === 1)
        return Promise.resolve(
          response({
            items: [historyEntry(1), historyEntry(2)],
            nextCursor: "older",
          }),
        );
      if (count === 2) return nextPage.promise;
      return allowRetry
        ? Promise.resolve(response({ items: [historyEntry(3)], nextCursor: null }))
        : new Promise<Response>(() => undefined);
    });
    await waitFor(() => {
      expect(requests).toHaveLength(2);
    });
    expect(requests[1]?.input).toEqual({
      limit: 50,
      cursor: "older",
      direction: "forward",
    });
    rerender(<ReportsPage />);
    expect(requests).toHaveLength(2);
    await act(async () => {
      nextPage.reject(new Error("Older history unavailable"));
      await nextPage.promise.catch(() => undefined);
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("loaded reports only");
    expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(2);
    rerender(<ReportsPage />);
    expect(requests).toHaveLength(2);
    allowRetry = true;
    fireEvent.click(screen.getByRole("button", { name: "Retry history" }));
    await waitFor(() => {
      expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(3);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(requests).toHaveLength(3);
    expect(requests[2]?.input).toEqual({
      limit: 50,
      cursor: "older",
      direction: "forward",
    });
  });

  it("shows exact history times on the organization clock", async () => {
    const previousTimeZone = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      renderHistory("lead", () =>
        Promise.resolve(
          response({
            items: [historyEntry(1)],
            nextCursor: null,
            organizationTimeZone: "Europe/Moscow",
          }),
        ),
      );
      const details = await screen.findByRole("button", { name: /Details for Week/ });
      fireEvent.click(details);
      expect(await screen.findByText(/Fri, May 15, (2026, )?12:00\sPM MSK/u)).toBeVisible();
    } finally {
      if (previousTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimeZone;
    }
  });

  it("renders a successful empty response as empty history", async () => {
    const { requests } = renderHistory("lead", () =>
      Promise.resolve(response({ items: [], nextCursor: null })),
    );
    expect(await screen.findByTestId("history-empty-state")).toHaveTextContent("No reports yet.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it.each(["lead", "head", "viewer"] as const)(
    "retains loaded %s history after a refetch failure",
    async (role) => {
      const result =
        role === "lead" ? { items: [historyEntry(1)], nextCursor: null } : compiledResult();
      // Callback arguments are positional; the unused one keeps its slot.
      const { requests, client } = renderHistory(role, (_request, count) =>
        count === 2
          ? Promise.reject(new Error("History refresh unavailable"))
          : Promise.resolve(response(result)),
      );
      await screen.findByTestId("history-panel-list");
      await act(async () => {
        await client.invalidateQueries();
      });
      // The list is complete and only old: its age is named, nothing is called missing.
      const notice = await screen.findByTestId("stale-data-notice");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(1);
      expect(requests).toHaveLength(2);
      fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
      await waitFor(() => {
        expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();
      });
      expect(requests).toHaveLength(3);
      expect(requests[2]).toEqual(requests[0]);
    },
  );

  it.each(["head", "viewer"] as const)(
    "retains %s rows when switching archive scope fails and retries the selected scope",
    async (role) => {
      const archiveRequest = Promise.withResolvers<Response>();
      // Callback arguments are positional; the unused one keeps its slot.
      const { requests, rerender } = renderHistory(role, (_request, count) =>
        count === 2 ? archiveRequest.promise : Promise.resolve(response(compiledResult())),
      );
      await screen.findByTestId("history-panel-list");
      fireEvent.click(screen.getByRole("checkbox", { name: "Show archived reports" }));
      await waitFor(() => {
        expect(requests).toHaveLength(2);
      });
      expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(1);
      await act(async () => {
        archiveRequest.reject(new Error("Archive unavailable"));
        await archiveRequest.promise.catch(() => undefined);
      });
      expect(await screen.findByRole("alert")).toHaveTextContent("loaded reports only");
      expect(within(screen.getByTestId("history-panel-list")).getAllByRole("link")).toHaveLength(1);
      rerender(<ReportsPage />);
      expect(requests).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "Retry history" }));
      await waitFor(() => {
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      });
      expect(requests).toHaveLength(3);
      expect(requests[1]?.input).toEqual({ includeArchive: true });
      expect(requests[2]).toEqual(requests[1]);
    },
  );
});
