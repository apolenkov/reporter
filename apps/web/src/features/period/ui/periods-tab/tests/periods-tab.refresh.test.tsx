import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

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
