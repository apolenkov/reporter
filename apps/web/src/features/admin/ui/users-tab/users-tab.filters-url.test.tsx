// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { UsersTab } from "../use-products-tab-state/users-tab";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Alpha",
  description: null,
  archived: false,
  headUserId: null,
};

const BASE_USER: AdminUserView = {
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

const HEAD: AdminUserView = {
  ...BASE_USER,
  id: "u2",
  name: "Petrov Head",
  lastName: "Petrov",
  firstName: "Head",
  email: "head@example.com",
  role: "head",
};

function renderUsers() {
  const { proxy } = createMockTRPC([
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
  render(<UsersTab users={[BASE_USER, HEAD]} groups={[GROUP]} />, { wrapper: Wrapper });
}

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

describe("UsersTab — filters in the page address", () => {
  beforeEach(() => {
    navigation.search = "tab=users";
    navigation.replace.mockReset();
  });

  it("restores role and search filters from a shared link", () => {
    navigation.search = "tab=users&usersRole=head&usersSearch=example";

    renderUsers();

    expect(screen.getByText("head@example.com")).toBeInTheDocument();
    expect(screen.queryByText("alice@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("1 user")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by role" })).toHaveValue("head");
  });

  it("writes role and search changes to tab-scoped parameters", () => {
    renderUsers();

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by role" }), {
      target: { value: "lead" },
    });
    let query = lastQuery();
    expect(query.get("usersRole")).toBe("lead");
    expect(query.get("usersSearch")).toBeNull();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search users" }), {
      target: { value: "alice" },
    });
    query = lastQuery();
    expect(query.get("usersRole")).toBe("lead");
    expect(query.get("usersSearch")).toBe("alice");
  });

  it("ignores an unknown role value from the address", () => {
    navigation.search = "tab=users&usersRole=ghost";

    renderUsers();

    expect(screen.getByRole("combobox", { name: "Filter by role" })).toHaveValue("all");
    expect(screen.getByText("2 users")).toBeInTheDocument();
  });
});
