// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { ReviewAcknowledgeBar } from "../review-acknowledge-bar/review-acknowledge-bar";

it("keeps both rosters usable and retries both groups from one line", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const roster = [{ userId: "other", userName: "Reader" }];
  const read = vi.fn().mockResolvedValue(roster);
  const { proxy } = createMockTRPC([
    { path: ["review", "acknowledgements"], queryByInput: read },
    { path: ["review", "acknowledge"], mutation: true },
  ]);
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <ReviewAcknowledgeBar
          reportId="report"
          groups={[
            { groupId: "one", label: "First" },
            { groupId: "two", label: "Second" },
          ]}
          currentUserId="current"
          isHeadOrAdmin
        />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(screen.getAllByText("Seen by Reader")).toHaveLength(2);
  });
  read.mockRejectedValue(new Error("offline"));
  await act(async () => {
    await client.refetchQueries();
  });
  await screen.findAllByTestId("stale-data-line");
  expect(screen.getAllByText("Seen by Reader")).toHaveLength(2);
  expect(screen.getByRole("button", { name: /First/u })).toBeEnabled();
  expect(screen.getByRole("button", { name: /Second/u })).toBeEnabled();
  expect(screen.getAllByTestId("stale-data-line")).toHaveLength(1);
  read.mockClear().mockResolvedValue(roster);
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByTestId("stale-data-line")).toBeNull();
  });
  expect(read).toHaveBeenCalledTimes(2);
});
