import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { ActionLogTab } from "../action-log-tab";
import { makeJob } from "../admin-tabs-mobile-select/jobs-tab.fixtures";
import { JobsTabView } from "../jobs/jobs-tab-view";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tab=actions"),
}));

const ACTION: AdminActionLogEvent = {
  id: "event-1",
  createdAt: "2026-08-14T10:15:30.000Z",
  userId: "user-1",
  role: "admin",
  procedure: "admin.saveUser",
  targetId: "target-1",
  ip: "127.0.0.1",
  correlationId: "request-1",
  durationMs: 12,
  status: "success",
  reason: null,
};

function wrap(node: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

describe("Admin data table captions", () => {
  it("gives the Action Log table a hidden screen-reader caption", async () => {
    const { proxy } = createMockTRPC([
      {
        path: ["admin", "actionLog", "list"],
        query: { items: [ACTION], nextCursor: null },
      },
    ]);
    wrap(
      <TRPCProxyContext.Provider value={proxy}>
        <ActionLogTab users={[]} timeZone="Europe/Moscow" />
      </TRPCProxyContext.Provider>,
    );

    const table = await screen.findByRole("table");
    const caption = table.querySelector("caption");
    expect(caption).toHaveClass("sr-only");
    expect(caption).toHaveTextContent("Action log with time, user and operation");
  });

  it("gives the Failed Jobs table a hidden screen-reader caption", () => {
    const job = makeJob("job-caption");
    const query = {
      data: { jobs: [job], nextCursor: null },
      isError: false,
      error: null,
      dataUpdatedAt: 1,
      isFetching: false,
      refetch: vi.fn(),
    };
    render(
      <JobsTabView
        timeZone="Europe/Moscow"
        queue="email-reminder"
        queueOptions={[{ value: "email-reminder", label: "Email reminders" }]}
        onQueueChange={vi.fn()}
        jobs={[job]}
        filteredJobs={[job]}
        isLoading={false}
        query={{ ...query, isFetchNextPageError: false }}
        hasNextPage={false}
        isFetchingNextPage={false}
        fetchNextPage={vi.fn()}
        search=""
        onSearchChange={vi.fn()}
        retryingId={null}
        retryPending={false}
        removingId={null}
        removePending={false}
        onRetry={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const table = screen.getByRole("table");
    const caption = table.querySelector("caption");
    expect(caption).toHaveClass("sr-only");
    expect(caption).toHaveTextContent("Failed jobs with their last errors");
  });
});
