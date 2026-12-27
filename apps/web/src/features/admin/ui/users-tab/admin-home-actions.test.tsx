// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { AdminSnapshot, PeriodListItem } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { AdminPanel } from "../activities-table/admin-panel";

vi.mock("../activities-table/admin-panel-content", () => ({
  AdminPanelContent: () => <h2>People list</h2>,
}));

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const OPEN_PERIOD: AdminSnapshot["periods"][number] = {
  id: PERIOD_ID,
  periodStart: new Date("2026-12-21T00:00:00Z"),
  periodEnd: new Date("2026-12-27T00:00:00Z"),
  deadline: new Date("2026-12-26T00:00:00Z"),
  weekLabel: null,
  periodState: "open",
  periodStatus: "open",
  status: "draft",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
  publishedSnapshot: null,
};

const PERIOD_ROW: PeriodListItem = {
  id: OPEN_PERIOD.id,
  periodStart: OPEN_PERIOD.periodStart,
  periodEnd: OPEN_PERIOD.periodEnd,
  deadline: OPEN_PERIOD.deadline,
  periodState: "open",
  periodStatus: "open",
  publishedAt: null,
  archived: false,
  autoPublished: false,
  autoArchived: false,
  submittedCount: 4,
  totalCount: 10,
  canReopen: false,
  canArchive: false,
};

interface HomeFixture {
  readonly open?: boolean;
  readonly reopen?: number;
  readonly failed?: number;
  readonly cached?: PeriodListItem;
}

function snapshotOf(open: boolean): AdminSnapshot {
  return {
    users: [],
    groups: [],
    projects: [],
    periods: open ? [OPEN_PERIOD] : [],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  };
}

async function renderHome({ open = true, reopen, failed, cached }: HomeFixture) {
  const countsRequested = vi.fn(() => ({ count: 99 }));
  const periodsRequested = vi.fn(() => ({ periods: [PERIOD_ROW], nextCursor: null }));
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"], query: snapshotOf(open) },
    { path: ["admin", "getSettings"], query: null },
    { path: ["admin", "pendingReopenCount"], query: countsRequested },
    { path: ["admin", "dlqCount"], query: countsRequested },
    { path: ["admin", "listPeriodsByState"], query: periodsRequested },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const reopenKey = proxy.admin.pendingReopenCount.queryOptions().queryKey;
  const jobsKey = proxy.admin.dlqCount.queryOptions().queryKey;
  const periodsKey = proxy.admin.listPeriodsByState.queryOptions({ bucket: "active" }).queryKey;
  if (reopen !== undefined) client.setQueryData(reopenKey, { count: reopen });
  if (failed !== undefined) client.setQueryData(jobsKey, { count: failed, byQueue: [] });
  if (cached !== undefined)
    client.setQueryData(periodsKey, { periods: [cached], nextCursor: null });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <AdminPanel activeTab="users" />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "First launch" });
  return { countsRequested, periodsRequested, client, reopenKey, jobsKey };
}

describe("Admin home action summary", () => {
  it("puts the cached reopen count and matching submission progress above people without fetching", async () => {
    const fixture = await renderHome({ reopen: 2, failed: 1, cached: PERIOD_ROW });
    const summary = screen.getByRole("region", { name: "Needs attention" });
    expect(
      within(summary).getByRole("link", { name: "2 pending reopen requests" }),
    ).toHaveAttribute("href", "/admin?tab=reopen");
    expect(within(summary).getByRole("link", { name: /1 failed job/u })).toHaveAttribute(
      "href",
      "/admin?tab=jobs",
    );
    expect(
      within(summary).getByRole("link", { name: /4 of 10 submitted \(last known\)/u }),
    ).toHaveAttribute("href", "/admin?tab=periods");
    expect(
      summary.compareDocumentPosition(screen.getByRole("heading", { name: "People list" })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(fixture.countsRequested).not.toHaveBeenCalled();
    expect(fixture.periodsRequested).not.toHaveBeenCalled();
  });

  it("uses a calm single line only for confirmed empty data", async () => {
    await renderHome({ open: false, reopen: 0, failed: 0 });
    expect(screen.getByText("No pending requests or failed jobs.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Needs attention" })).not.toBeInTheDocument();
  });

  it("does not invent submission counts for a first visit without period data", async () => {
    const fixture = await renderHome({ reopen: 0, failed: 0 });
    expect(screen.getByRole("link", { name: /Submission progress in Periods/u })).toHaveAttribute(
      "href",
      "/admin?tab=periods",
    );
    expect(screen.queryByText(/4 of 10 submitted/u)).not.toBeInTheDocument();
    expect(screen.queryByText("No pending requests or failed jobs.")).not.toBeInTheDocument();
    expect(fixture.periodsRequested).not.toHaveBeenCalled();
  });

  it("does not use counts belonging to a mismatched period start", async () => {
    await renderHome({
      reopen: 0,
      failed: 0,
      cached: { ...PERIOD_ROW, periodStart: new Date("2026-12-14T00:00:00Z") },
    });
    expect(
      screen.getByRole("link", { name: /Submission progress in Periods/u }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/4 of 10 submitted/u)).not.toBeInTheDocument();
  });

  it("does not treat a failed refresh of the existing count as confirmed zero", async () => {
    const fixture = await renderHome({ open: false, reopen: 0, failed: 0 });
    expect(screen.getByText("No pending requests or failed jobs.")).toBeInTheDocument();
    await expect(
      fixture.client.query({
        queryKey: fixture.reopenKey,
        queryFn: () => Promise.reject(new Error("synthetic count refresh failed")),
      }),
    ).rejects.toThrow("synthetic count refresh failed");
    expect(await screen.findByText("Action counts are not available yet.")).toBeInTheDocument();
    expect(screen.queryByText("No pending requests or failed jobs.")).not.toBeInTheDocument();
    expect(fixture.countsRequested).not.toHaveBeenCalled();
  });

  it("does not claim no pending work before counts arrive and updates from existing cache", async () => {
    const fixture = await renderHome({ open: false });
    expect(screen.getByText("Action counts are not available yet.")).toBeInTheDocument();
    expect(screen.queryByText("No pending requests or failed jobs.")).not.toBeInTheDocument();
    fixture.client.setQueryData(fixture.reopenKey, { count: 2 });
    fixture.client.setQueryData(fixture.jobsKey, { count: 0, byQueue: [] });
    expect(
      await screen.findByRole("link", { name: "2 pending reopen requests" }),
    ).toBeInTheDocument();
    expect(fixture.countsRequested).not.toHaveBeenCalled();
  });
});
