import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { GroupsTab } from "../groups/groups-tab";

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

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const SAVED_VERSION = "2026-07-15T10:05:00.000Z";
const GROUP = {
  id: "g-1",
  name: "Alpha",
  description: null,
  archived: false,
  headUserId: null,
  updatedAt: "2026-07-15T10:00:00.000Z",
};

function renderTab() {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "saveReportingGroup"], mutation: true },
    { path: ["admin", "archiveReportingGroup"], mutation: true },
    { path: ["admin", "attachProductToGroup"], mutation: true },
    { path: ["admin", "detachProductFromGroup"], mutation: true },
    { path: ["admin", "listGroupProducts"], query: [] },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "listProductGroups"] },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <GroupsTab
          groups={[GROUP]}
          users={[]}
          products={[
            { id: "p-1", name: "Billing", leadOwnerId: "u-1", stages: [], status: "active" },
          ]}
        />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  const save = expectDefined(captured["admin.saveReportingGroup"]);
  save.mutationFn.mockImplementation((input) =>
    Promise.resolve({ ...(input as object), updatedAt: new Date(SAVED_VERSION) }),
  );
  return { save, attach: expectDefined(captured["admin.attachProductToGroup"]) };
}

async function openNewGroup(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(expectDefined(screen.getAllByRole("button", { name: "Add group" })[0]));
  await user.type(screen.getByLabelText(/^name$/i), name);
}

async function submitGroup(user: ReturnType<typeof userEvent.setup>) {
  const dialog = screen.getByRole("dialog");
  await user.click(expectDefined(dialog.querySelector<HTMLElement>('button[type="submit"]')));
}

describe("GroupsTab row versions", () => {
  it("creates a second group without the version of the first one", async () => {
    const user = userEvent.setup();
    const { save } = renderTab();
    await openNewGroup(user, "First");
    await submitGroup(user);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await openNewGroup(user, "Second");
    await submitGroup(user);
    await waitFor(() => {
      expect(save.calls).toHaveLength(2);
    });

    expect(save.calls[1]).toMatchObject({ name: "Second" });
    expect(save.calls[1]).not.toHaveProperty("expectedUpdatedAt");
  });

  it("retries with the version just saved when only the products were refused", async () => {
    const user = userEvent.setup();
    const { save, attach } = renderTab();
    attach.mutationFn.mockRejectedValueOnce(new Error("Product is already attached to Beta."));
    await user.click(screen.getByRole("button", { name: "Edit Alpha" }));
    await user.click(await screen.findByRole("checkbox", { name: /Billing/ }));
    await submitGroup(user);
    await screen.findByRole("alert");

    await submitGroup(user);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(save.calls).toMatchObject([
      { id: "g-1", expectedUpdatedAt: GROUP.updatedAt },
      { id: "g-1", expectedUpdatedAt: SAVED_VERSION },
    ]);
  });
});
