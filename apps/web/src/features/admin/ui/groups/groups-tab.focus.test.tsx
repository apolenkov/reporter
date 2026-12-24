import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { GroupsTab } from "./groups-tab";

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

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GROUP: AdminGroupView = {
  id: "g-1",
  name: "Alpha Group",
  description: "First group",
  archived: false,
  headUserId: "u-head-1",
};

const USER: AdminUserView = {
  id: "u-head-1",
  name: "Alice Head",
  lastName: "Alice",
  firstName: "Head",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "head",
  groupId: "g-1",
  department: "Engineering",
  isActive: true,
};

function renderTab() {
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"] },
    { path: ["admin", "saveReportingGroup"], mutation: true },
    { path: ["admin", "archiveReportingGroup"], mutation: true },
    { path: ["admin", "listGroupProducts"], query: [] },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "attachProductToGroup"], mutation: true },
    { path: ["admin", "detachProductFromGroup"], mutation: true },
    { path: ["admin", "listProductGroups"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(
    <GroupsTab
      groups={[GROUP, { ...GROUP, id: "g-2", name: "Beta Group" }]}
      users={[USER]}
      products={[]}
    />,
    { wrapper: Wrapper },
  );
}

describe("GroupsTab — archive dialog focus", () => {
  it.each(["cancel", "escape"] as const)(
    "returns focus to the row menu button after %s",
    async (how) => {
      renderTab();
      const user = userEvent.setup();
      const trigger = screen.getByRole("button", { name: "More actions for Alpha Group" });
      await user.click(trigger);
      await user.click(screen.getByRole("menuitem", { name: "Archive" }));

      const dialog = await screen.findByRole("alertdialog");
      if (how === "cancel") {
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      } else {
        fireEvent.keyDown(document, { key: "Escape" });
      }
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    },
  );
});

describe("GroupsTab — focus management", () => {
  it("group-name input receives focus when the dialog opens (autoFocus)", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Add group" }));

    const input = screen.getByLabelText(/^name$/i);
    // React honours autoFocus on conditionally-mounted elements in jsdom;
    // dropping the autoFocus wiring in production code fails this assert.
    expect(input).toHaveFocus();
  });

  it("focus returns to the trigger button after the dialog closes via Cancel", async () => {
    renderTab();
    const addBtn = screen.getByRole("button", { name: "Add group" });
    addBtn.focus();
    fireEvent.click(addBtn);

    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByTestId("crud-sheet")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(addBtn).toHaveFocus();
    });
  });

  it("focus returns to the trigger button after the dialog closes via Escape", async () => {
    renderTab();
    const addBtn = screen.getByRole("button", { name: "Add group" });
    addBtn.focus();
    fireEvent.click(addBtn);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByTestId("crud-sheet")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(addBtn).toHaveFocus();
    });
  });
});
