// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { DashboardContent } from "../dashboard-content";

vi.mock("next/navigation", () => ({
  usePathname: () => "/head/dashboard",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const SESSION: SessionState = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
  isLoading: false,
  isAuthenticated: true,
};

const REQUEST = {
  id: "request-1",
  reportSectionId: "section-1",
  reason: "The numbers need correction.",
  status: "pending",
  reviewNote: null,
  reviewedAt: null,
  createdAt: "2025-07-28T21:30:00.000Z",
  requestedBy: { id: "user-1", name: "Alice", email: "alice@example.test" },
  reviewedBy: null,
  sectionStatus: "submitted",
  report: {
    id: "report-1",
    weekLabel: null,
    periodStart: "2025-07-21T00:00:00.000Z",
    periodEnd: "2025-07-25T00:00:00.000Z",
  },
};

const PENDING_SOURCE = {
  error: null,
  isError: false,
  retry: vi.fn(),
  stalled: false,
  updatedAt: 0,
  isFetching: false,
};

describe("DashboardContent reopen requests without a weekly report", () => {
  it("shows when a request was made on the organization clock from the session", async () => {
    const { proxy } = createMockTRPC([
      { path: ["admin", "listReopenRequests"], query: { items: [REQUEST], nextCursor: null } },
      { path: ["admin", "pendingReopenCount"], query: { count: 1 } },
      { path: ["admin", "respondReopenRequest"], mutation: true },
    ]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    render(
      <SessionContext.Provider value={SESSION}>
        <QueryClientProvider client={client}>
          <TRPCProxyContext.Provider value={proxy}>
            <DashboardContent
              organizationName="Organization"
              weeklyReport={undefined}
              weeklyState={PENDING_SOURCE}
              review={undefined}
              reviewState={PENDING_SOURCE}
              activity={undefined}
              activityState={PENDING_SOURCE}
              revokeAllPending={false}
              onRevokeAll={vi.fn()}
              onRefreshDashboard={vi.fn()}
            />
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </SessionContext.Provider>,
    );

    // 21:30 UTC is already the next day on the organization clock.
    expect(await screen.findByText(/Jul 29, 2025.*12:30\sAM\sMSK/u)).toBeVisible();
  });
});
