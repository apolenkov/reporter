import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import type { AdminUserView } from "../../../model/admin-types/admin-types";
import { UsersTab } from "../users-tab";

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

const USER: AdminUserView = {
  id: "u1",
  name: "Ivanova Alice",
  lastName: "Ivanova",
  firstName: "Alice",
  middleName: null,
  position: "Team Lead",
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Alpha",
  isActive: true,
};

function renderUsers() {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "saveUser"], mutation: true },
    { path: ["admin", "deleteUser"], mutation: true },
    { path: ["admin", "deactivateUser"], mutation: true },
    { path: ["admin", "activateUser"], mutation: true },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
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
  render(<UsersTab users={[USER]} groups={[]} />, { wrapper: Wrapper });
  return expectDefined(captured["admin.deactivateUser"]);
}

describe("UsersTab: deactivating a user asks first", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function openDeactivate(name: string) {
    const trigger = screen.getByRole("button", { name: `More actions for ${name}` });
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("menuitem", { name: `Deactivate ${name}` }));
    return trigger;
  }

  it("names the user and sends the request only after confirmation", async () => {
    const deactivate = renderUsers();
    deactivate.mutationFn.mockResolvedValue({ success: true });

    await openDeactivate("Ivanova Alice");

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent(USER.name);
    expect(within(dialog).getByRole("button", { name: "Deactivate" })).toHaveAttribute(
      "data-variant",
      "default",
    );
    expect(deactivate.mutationFn).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(deactivate.mutationFn).toHaveBeenCalledOnce();
    });
    expect(deactivate.calls[0]).toEqual({ userId: USER.id });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("returns focus to the row menu after Cancel", async () => {
    const deactivate = renderUsers();
    const trigger = await openDeactivate("Ivanova Alice");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(deactivate.mutationFn).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("keeps the dialog open with the reason when the server refuses", async () => {
    const deactivate = renderUsers();
    deactivate.mutationFn.mockRejectedValue(new Error("Last active admin"));
    await openDeactivate("Ivanova Alice");
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    expect(await within(dialog).findByRole("alert", {}, { timeout: 1000 })).toHaveTextContent(
      "Failed to deactivate the user",
    );
    expect(within(dialog).getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});
