import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import type { AdminUserView } from "../../../model/admin-types/admin-types";
import { UsersTab } from "../users-tab";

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

describe("UsersTab: deactivating a user", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the request from the first click, without a confirmation", async () => {
    const deactivate = renderUsers();
    deactivate.mutationFn.mockResolvedValue({ success: true });

    await userEvent.click(screen.getByRole("button", { name: "Deactivate Ivanova Alice" }));

    await waitFor(() => expect(deactivate.mutationFn).toHaveBeenCalledOnce());
    expect(deactivate.calls[0]).toEqual({ userId: USER.id });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
