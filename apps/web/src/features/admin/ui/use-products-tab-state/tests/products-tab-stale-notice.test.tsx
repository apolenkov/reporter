import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { AdminPanel } from "../../activities-table/admin-panel";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

const snapshot = {
  groups: [{ id: "g1", name: "Alpha", description: null, archived: false, headUserId: null }],
  users: [
    {
      id: "u1",
      name: "Alice Stone",
      lastName: "Stone",
      firstName: "Alice",
      middleName: null,
      position: null,
      email: "alice@example.test",
      role: "lead",
      reportingGroupId: "g1",
      reportingGroupName: "Alpha",
      isActive: true,
    },
  ],
  projects: [{ id: "p1", name: "Checkout", leadId: "u1", archived: false }],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

const ownershipRows = [{ productId: "p1", group: { id: "g1", name: "Alpha" } }];
const stageCounts = [{ projectId: "p1", count: 3 }];

// Alternates success and refusal per fetch: mount succeeds, the next
// background refetch fails, and the following one (the Retry) succeeds again.
interface Flaky<T> {
  readonly query: () => Promise<T>;
  readonly calls: () => number;
}

function flakyQuery<T>(value: T): Flaky<T> {
  let attempts = 0;
  return {
    calls: () => attempts,
    query: () => {
      attempts += 1;
      return attempts % 2 === 1
        ? Promise.resolve(value)
        : Promise.reject(new Error("offline refresh"));
    },
  };
}

function renderProductsPanel(): {
  readonly client: QueryClient;
  readonly ownership: Flaky<typeof ownershipRows>;
  readonly counts: Flaky<typeof stageCounts>;
} {
  const ownership = flakyQuery(ownershipRows);
  const counts = flakyQuery(stageCounts);
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"], query: snapshot },
    { path: ["admin", "getSettings"], query: { defaultTimezone: "Europe/Berlin" } },
    { path: ["admin", "listProductGroupOwnership"], query: ownership.query },
    { path: ["admin", "listStageAssignmentCounts"], query: counts.query },
    { path: ["admin", "saveProject"], mutation: true },
    { path: ["admin", "deleteProject"], mutation: true },
  ]);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(<AdminPanel activeTab="products" />, { wrapper: Wrapper });
  return { client, ownership, counts };
}

describe("Products tab keeps loaded reads across a failed refresh", () => {
  it("keeps the group chip and the stage count, and one notice with a retry covers both reads", async () => {
    const { client, ownership, counts } = renderProductsPanel();

    expect(await screen.findByTestId("product-group-chips")).toHaveTextContent("Alpha");
    expect(screen.getByTestId("product-stages-unassigned")).toHaveTextContent(
      "Not assigned: 4 stages",
    );
    expect(screen.queryByTestId("stale-data-notice")).toBeNull();

    await act(async () => {
      await client.refetchQueries();
    });

    const notices = await screen.findAllByTestId("stale-data-notice");
    expect(notices).toHaveLength(1);
    const notice = notices[0];
    if (!notice) throw new Error("stale notice is missing");
    expect(within(notice).getByRole("status")).toHaveTextContent(/Showing data as of/u);

    expect(screen.getByTestId("product-group-chips")).toHaveTextContent("Alpha");
    expect(screen.queryByTestId("product-group-chips-error")).toBeNull();
    expect(screen.getByTestId("product-stages-unassigned")).toHaveTextContent(
      "Not assigned: 4 stages",
    );
    expect(screen.queryByText("Stages unavailable")).toBeNull();
    expect(screen.queryByText("Could not load stage assignment counts")).toBeNull();

    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.queryAllByTestId("stale-data-notice")).toHaveLength(0);
    });
    expect(screen.getByTestId("product-group-chips")).toHaveTextContent("Alpha");
    expect(ownership.calls()).toBe(3);
    expect(counts.calls()).toBe(3);
  });
});
