// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminTab } from "../../model/admin-tab-dependencies";
import { AdminPanelContent } from "../activities-table/admin-panel-content";
import { baseSettings } from "../products-tab/settings-tab.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../../period", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../period")>()),
  PeriodsTab: ({ snapshotIssue }: { readonly snapshotIssue?: () => React.ReactNode }) => (
    <>
      {snapshotIssue?.()}
      <p>Period list</p>
    </>
  ),
}));

type ContentProps = Parameters<typeof AdminPanelContent>[0];

const SESSION: SessionState = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
  isLoading: false,
  isAuthenticated: true,
};

const REQUEST = {
  id: "request-1",
  status: "pending",
  reason: "The numbers need correction.",
  reviewNote: null,
  reviewedAt: null,
  reviewedBy: null,
  createdAt: "2025-07-28T21:30:00.000Z",
  requestedBy: { name: "Alice", email: "alice@example.test" },
  report: {
    periodStart: "2025-07-21T00:00:00.000Z",
    periodEnd: "2025-07-25T00:00:00.000Z",
    weekLabel: null,
  },
};

const JOB = {
  id: "job-1",
  name: "send-reminder-email",
  failedReason: "SMTP timeout",
  stacktrace: [],
  attemptsMade: 3,
  timestamp: Date.parse("2025-07-28T21:30:00.000Z"),
};

const EVENT = {
  id: "action-1",
  createdAt: "2025-07-28T21:30:00.000Z",
  userId: "user-1",
  role: "admin",
  procedure: "admin.saveUser",
  targetId: null,
  ip: null,
  correlationId: "request-code-1",
  durationMs: 5,
  status: "success",
  reason: null,
};

// 21:30 UTC is already the next day on the organization clock.
const ORGANIZATION_MOMENT = /Jul 29, 2025.*12:30\sAM\sMSK/u;

function renderPanel(activeTab: AdminTab, overrides?: Partial<ContentProps>) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "listReopenRequests"], query: { items: [REQUEST], nextCursor: null } },
    { path: ["admin", "respondReopenRequest"], mutation: true },
    { path: ["admin", "jobs", "listFailed"], query: { jobs: [JOB], nextCursor: null } },
    { path: ["admin", "jobs", "retryFailed"], mutation: true },
    { path: ["admin", "jobs", "removeFailed"], mutation: true },
    { path: ["admin", "dlqCount"], query: { count: 1, byQueue: [] } },
    { path: ["admin", "actionLog", "list"], query: { items: [EVENT], nextCursor: null } },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <SessionContext.Provider value={SESSION}>
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <AdminPanelContent
            activeTab={activeTab}
            data={undefined}
            settings={undefined}
            snapshotError={false}
            settingsError
            retrySnapshot={vi.fn()}
            retrySettings={vi.fn()}
            {...overrides}
          />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </SessionContext.Provider>,
  );
}

describe("AdminPanelContent when the settings request failed", () => {
  it("keeps the reopen requests, their action and the organization clock", async () => {
    renderPanel("reopen");

    expect(await screen.findByText(/The numbers need correction\./u)).toBeVisible();
    expect(screen.getByRole("button", { name: /Respond/u })).toBeEnabled();
    expect(screen.getByText(ORGANIZATION_MOMENT)).toBeVisible();
    expect(screen.queryByText("Settings could not be loaded.")).not.toBeInTheDocument();
  });

  it("keeps the failed jobs, their actions and the organization clock", async () => {
    renderPanel("jobs");

    const retry = await screen.findByRole("button", { name: /^Retry/u });
    expect(retry).toHaveAccessibleName(ORGANIZATION_MOMENT);
    expect(screen.getByRole("button", { name: /^Delete/u })).toBeEnabled();
    expect(screen.getByText(ORGANIZATION_MOMENT)).toBeVisible();
  });

  it("keeps the action log, its details and the organization clock", async () => {
    renderPanel("actions");

    expect(await screen.findByRole("button", { name: /details/iu })).toBeEnabled();
    expect(screen.getByText(ORGANIZATION_MOMENT)).toBeVisible();
    expect(screen.getByRole("searchbox")).toBeEnabled();
  });
});

describe("AdminPanelContent periods without the first-launch data", () => {
  it("keeps the period list and offers to retry", async () => {
    const retrySnapshot = vi.fn();
    renderPanel("periods", {
      settings: baseSettings,
      settingsError: false,
      snapshotError: true,
      retrySnapshot,
    });

    expect(screen.getByText("Period list")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retrySnapshot).toHaveBeenCalledOnce();
  });
});

describe("phone loading layout", () => {
  it.each(["users", "groups", "products"] as const)("matches the %s cards below sm", (tab) => {
    renderPanel(tab);
    const cards = screen.getByTestId("skeleton-cards");
    expect(cards).toHaveClass("sm:hidden");
    expect(cards.lastElementChild?.children).toHaveLength(6);
    expect(cards).toHaveAttribute("data-catalog", tab);
    expect(screen.getByTestId("skeleton-table-grid")).toHaveClass(
      "max-sm:hidden",
      "overflow-x-auto",
    );
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });
  it("keeps the activities grid", () => {
    renderPanel("activities");
    expect(screen.queryByTestId("skeleton-cards")).toBeNull();
    expect(screen.getByTestId("skeleton-table-grid")).not.toHaveClass("max-sm:hidden");
  });
});
