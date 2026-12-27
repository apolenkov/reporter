import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { AdminQueryIssue } from "../../../../../shared/ui/feedback/admin-states/admin-query-issue";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));
import { archivedRow, openRow, renderTab } from "../periods-tab.test-harness";

it.each([false, true])(
  "shows a single busy retry for archive refresh (active failed: %s)",
  async (both) => {
    const pending = Promise.withResolvers<undefined>();
    let archiveReads = 0;
    let activeReads = 0;
    const { qc, trpc } = renderTab({
      activeQuery: () => {
        activeReads += 1;
        if (both && activeReads === 2) throw new Error("active failed");
        return { periods: [openRow], nextCursor: null };
      },
      archivePages: async () => {
        archiveReads += 1;
        if (archiveReads === 2) throw new Error("archive failed");
        if (archiveReads === 3) await pending.promise;
        return { periods: [archivedRow], nextCursor: null };
      },
    });
    await screen.findByTestId(`periods-active-row-${openRow.id}`);
    await userEvent.click(screen.getByTestId("periods-archive-toggle"));
    await screen.findByTestId(`periods-archive-row-${archivedRow.id}`);
    await act(async () => {
      await qc.invalidateQueries(trpc.admin.listPeriodsByState.pathFilter());
    });
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(1);
    });
    const retry = screen.getByRole("button", { name: "Retry" });
    await userEvent.tripleClick(retry);
    expect(screen.getByRole("button", { name: "Retry" })).toHaveAttribute("aria-busy", "true");
    expect(archiveReads).toBe(3);
    if (both) expect(activeReads).toBe(3);
    pending.resolve(undefined);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    });
  },
);

it("retries the snapshot and both unavailable lists from one alert", async () => {
  const fail = () => {
    throw new Error("Unavailable");
  };
  const activeQuery = vi.fn(fail);
  const archivePages = vi.fn(fail);
  const retrySnapshot = vi.fn();
  renderTab({
    activeQuery,
    archivePages,
    snapshotIssue: (retryLists) => (
      <AdminQueryIssue
        description={retryLists ? "All unavailable" : "Snapshot unavailable"}
        onRetry={() => {
          retrySnapshot();
          retryLists?.();
        }}
      />
    ),
  });
  expect(await screen.findByText("All unavailable")).toBeVisible();
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(retrySnapshot).toHaveBeenCalledOnce();
  await waitFor(() => {
    expect(activeQuery).toHaveBeenCalledTimes(2);
    expect(archivePages).toHaveBeenCalledTimes(2);
  });
});
