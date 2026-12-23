import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { UsersTab } from "../use-products-tab-state/users-tab";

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

// Mutation behavior is asserted through callbacks and UI state; toast output is
// stubbed so those assertions stay focused on the Users flow.
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function buildProxy() {
  return createMockTRPC([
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
}

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Alpha",
  description: null,
  archived: false,
  headUserId: null,
};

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

function renderTab(users: AdminUserView[] = [USER], groups: AdminGroupView[] = [GROUP]) {
  const { proxy, captured } = buildProxy();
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

  render(<UsersTab users={users} groups={groups} />, { wrapper: Wrapper });
  return { qc, captured, proxy };
}

describe("UsersTab — role label rendering", () => {
  const ROLE_BADGE_TOKENS = [
    ["lead", "Reporter"],
    ["head", "Head"],
    ["admin", "Admin"],
    ["viewer", "Viewer"],
  ] as const;

  it("pluralizes the user count badge", () => {
    renderTab([USER]);
    expect(screen.getByText("1 user")).toBeInTheDocument();
    expect(screen.queryByText("1 users")).toBeNull();
  });

  it("uses the plural form for several users", () => {
    renderTab([USER, { ...USER, id: "u2" }]);
    expect(screen.getByText("2 users")).toBeInTheDocument();
  });

  it("contains the wide table in its local horizontal scroll surface", () => {
    renderTab();

    expect(screen.getByTestId("users-table").parentElement).toHaveClass(
      "relative",
      "overflow-x-auto",
    );
  });

  it("renders the head role's badge with the shared label, not the raw token", () => {
    const headUser: AdminUserView = { ...USER, id: "u2", role: "head" };
    renderTab([headUser]);

    const row = screen.getByText(headUser.email).closest("tr");
    expect(row).not.toBeNull();
    const badge = within(row as HTMLElement).getByText(/^Head$/);
    expect(badge.textContent).toBe("Head");
  });

  it("uses neutral muted tokens for every role badge", () => {
    const users = ROLE_BADGE_TOKENS.map(([role]) => ({
      ...USER,
      id: `user-${role}`,
      email: `${role}@example.com`,
      role,
    }));
    renderTab(users);

    for (const [role, label] of ROLE_BADGE_TOKENS) {
      const row = screen.getByText(`${role}@example.com`).closest("tr");
      expect(row).not.toBeNull();
      const badge = within(row as HTMLElement).getByText(label);

      expect(badge).toHaveClass("bg-[var(--color-muted)]", "text-[var(--color-muted-foreground)]");
      expect(badge.getAttribute("style")).toBeNull();
      expect(badge.className).not.toContain("color-status-");
      expect(badge.className).not.toContain("color-chip-");
    }
  });

  it("uses semantic muted tokens for the inactive badge", () => {
    const inactiveUser: AdminUserView = {
      ...USER,
      id: "u3",
      isActive: false,
    };
    renderTab([inactiveUser]);
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "inactive" },
    });

    const row = screen.getByText(inactiveUser.email).closest("tr");
    expect(row).not.toBeNull();
    const badge = within(row as HTMLElement).getByText("inactive");
    expect(badge).toHaveClass("bg-[var(--color-muted)]", "text-[var(--color-muted-foreground)]");
  });
});
