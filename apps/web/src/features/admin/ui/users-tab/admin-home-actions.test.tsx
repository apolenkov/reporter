// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import type { AdminSnapshot, PeriodListItem } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createTranslatorFor } from "../../../../i18n/translate";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { AdminPanel } from "../admin-panel/admin-panel";

vi.mock("../admin-panel/admin-panel-content", () => ({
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
  readonly progress?: PeriodListItem;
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

async function renderHome({ open = true, reopen, failed, progress = PERIOD_ROW }: HomeFixture) {
  const countsRequested = vi.fn(() => ({ count: 99 }));
  const periodsRequested = vi.fn(() => ({
    periods: open ? [progress] : [],
    nextCursor: null,
  }));
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"], query: snapshotOf(open) },
    { path: ["admin", "getSettings"], query: null },
    { path: ["admin", "pendingReopenCount"], query: countsRequested },
    { path: ["admin", "dlqCount"], query: countsRequested },
    { path: ["admin", "listPeriodsByState"], queryByInput: periodsRequested },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const reopenKey = proxy.admin.pendingReopenCount.queryOptions().queryKey;
  const jobsKey = proxy.admin.dlqCount.queryOptions().queryKey;
  if (reopen !== undefined) client.setQueryData(reopenKey, { count: reopen });
  if (failed !== undefined) client.setQueryData(jobsKey, { count: failed, byQueue: [] });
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
  it("reads open periods with the snapshot and reuses existing counts", async () => {
    const fixture = await renderHome({ reopen: 2, failed: 1 });
    const summary = screen.getByRole("region", { name: "Needs attention" });
    expect(
      within(summary).getByRole("link", { name: "2 pending reopen requests" }),
    ).toHaveAttribute("href", "/admin?tab=reopen");
    expect(within(summary).getByRole("link", { name: /1 failed job/u })).toHaveAttribute(
      "href",
      "/admin?tab=jobs",
    );
    expect(within(summary).getByRole("link", { name: /4 of 10 submitted/u })).toHaveAttribute(
      "href",
      `/admin?tab=periods&periodsSearch=${encodeURIComponent("Week 52, Dec 21–27, 2026")}`,
    );
    expect(
      summary.compareDocumentPosition(screen.getByRole("heading", { name: "People list" })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(fixture.countsRequested).not.toHaveBeenCalled();
    expect(fixture.periodsRequested).toHaveBeenCalledTimes(1);
    expect(fixture.periodsRequested).toHaveBeenCalledWith({ bucket: "open" });
  });

  it("uses a calm single line only for confirmed empty data", async () => {
    await renderHome({ open: false, reopen: 0, failed: 0 });
    expect(screen.getByText("No pending requests or failed jobs.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Needs attention" })).not.toBeInTheDocument();
  });

  it("shows progress on the first visit without cached periods", async () => {
    await renderHome({ reopen: 0, failed: 0 });
    expect(await screen.findByRole("link", { name: "Week 52: 4 of 10 submitted" })).toHaveAttribute(
      "href",
      `/admin?tab=periods&periodsSearch=${encodeURIComponent("Week 52, Dec 21–27, 2026")}`,
    );
    expect(screen.queryByText(/last known/u)).toBeNull();
  });

  it("omits complete weeks", async () => {
    await renderHome({ reopen: 0, failed: 0, progress: { ...PERIOD_ROW, submittedCount: 10 } });
    expect(await screen.findByText("No pending requests or failed jobs.")).toBeVisible();
    expect(screen.queryByRole("link", { name: /submitted/u })).toBeNull();
  });

  it.each([
    [1, "1 запрос на возврат", "1 сбойная задача"],
    [2, "2 запроса на возврат", "2 сбойные задачи"],
    [5, "5 запросов на возврат", "5 сбойных задач"],
    [21, "21 запрос на возврат", "21 сбойная задача"],
  ] as const)("uses Russian plural forms for %i", (count, requests, jobs) => {
    const t = createTranslatorFor("ru", "adminCore");
    expect(t("shell.reopenPendingCount", { count })).toBe(requests);
    expect(t("home.failedJobs", { count })).toBe(jobs);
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
    await waitFor(() => {
      expect(screen.queryByText("No pending requests or failed jobs.")).not.toBeInTheDocument();
    });
    // The stale notice above the page tells about the failure.
    expect(screen.queryByText("Some data could not be loaded.")).toBeNull();
    expect(fixture.countsRequested).not.toHaveBeenCalled();
  });

  it("does not claim no pending work before counts arrive and updates from existing cache", async () => {
    const fixture = await renderHome({ open: false });
    expect(screen.getByTestId("admin-home-actions")).toBeEmptyDOMElement();
    expect(screen.queryByText("Some data could not be loaded.")).toBeNull();
    expect(screen.queryByText("No pending requests or failed jobs.")).not.toBeInTheDocument();
    fixture.client.setQueryData(fixture.reopenKey, { count: 2 });
    fixture.client.setQueryData(fixture.jobsKey, { count: 0, byQueue: [] });
    expect(
      await screen.findByRole("link", { name: "2 pending reopen requests" }),
    ).toBeInTheDocument();
    expect(fixture.countsRequested).not.toHaveBeenCalled();
  });
});
