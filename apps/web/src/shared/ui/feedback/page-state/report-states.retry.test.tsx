import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { SessionContext } from "../../../lib/auth/session-provider";
import { NoPeriodState } from "./report-states";

const loadSnapshot = vi.hoisted(() => vi.fn<() => Promise<never>>());

vi.mock("../../../lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reports: {
      compiledHistory: {
        queryOptions: () => ({
          queryKey: ["history"],
          queryFn: () => Promise.resolve({ entries: [], archiveCount: 0 }),
        }),
      },
    },
    admin: {
      snapshot: {
        queryOptions: () => ({ queryKey: ["admin", "snapshot"], queryFn: loadSnapshot }),
      },
    },
  }),
}));

const ADMIN = { id: "user-1", name: "Reader", email: "reader@example.com", role: "admin" } as const;

it("offers an Admin a retry only after the snapshot fails and loads it again", async () => {
  let fail: (reason: Error) => void = vi.fn();
  loadSnapshot.mockImplementation(
    () =>
      // Promise executors receive resolve first; only reject is needed here.
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SessionContext.Provider
        value={{ user: ADMIN, organization: null, isLoading: false, isAuthenticated: true }}
      >
        <NoPeriodState />
      </SessionContext.Provider>
    </QueryClientProvider>,
  );

  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  fail(new Error("offline"));
  await userEvent.click(await screen.findByRole("button", { name: "Retry" }));

  expect(loadSnapshot).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
});
