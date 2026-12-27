// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import {
  type AcknowledgeGroup,
  ReviewAcknowledgeBar,
} from "../review-acknowledge-bar/review-acknowledge-bar";

function renderRosters(read: () => Promise<unknown>, groups: AcknowledgeGroup[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { proxy } = createMockTRPC([
    { path: ["review", "acknowledgements"], queryByInput: read },
    { path: ["review", "acknowledge"], mutation: true },
  ]);
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <ReviewAcknowledgeBar
          reportId="report"
          groups={groups}
          currentUserId="current"
          isHeadOrAdmin
        />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return client;
}

it("keeps Retry after a second failure when no roster has loaded", async () => {
  const read = vi.fn<() => Promise<unknown>>().mockRejectedValue(new Error("offline"));
  renderRosters(read, [{ groupId: "one", label: "First" }]);

  await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(read).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load acknowledgements");
  });
  expect(screen.queryByText(/data as of/i)).not.toBeInTheDocument();
  read.mockResolvedValue([{ userId: "other", userName: "Reader" }]);
  await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Seen by Reader")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
});

it("keeps the missing roster caption during an outstanding retry", async () => {
  const held = Promise.withResolvers<unknown>();
  const read = vi
    .fn<() => Promise<unknown>>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockReturnValueOnce(held.promise);
  renderRosters(read, [{ groupId: "one", label: "First" }]);
  const retry = await screen.findByRole("button", { name: "Retry" });
  await userEvent.click(retry);
  await waitFor(() => {
    expect(retry).toHaveAttribute("aria-busy", "true");
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Could not load acknowledgements");
  expect(retry).toHaveFocus();
  held.resolve([{ userId: "other", userName: "Reader" }]);
  expect(await screen.findByText("Seen by Reader")).toBeVisible();
  expect(retry).not.toBeInTheDocument();
});

it("keeps both rosters usable and retries both groups from one line", async () => {
  const roster = [{ userId: "other", userName: "Reader" }];
  const read = vi.fn<() => Promise<unknown>>().mockResolvedValue(roster);
  const client = renderRosters(read, [
    { groupId: "one", label: "First" },
    { groupId: "two", label: "Second" },
  ]);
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
