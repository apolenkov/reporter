// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView } from "../../model/admin-types/admin-types";
import { GroupsTab } from "./groups-tab";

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

const ACTIVE: AdminGroupView = {
  id: "g-active",
  name: "Alpha Group",
  description: "First",
  archived: false,
  headUserId: null,
};

const ARCHIVED: AdminGroupView = {
  id: "g-archived",
  name: "Beta Group",
  description: "Second",
  archived: true,
  headUserId: null,
};

function renderGroups() {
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
  render(<GroupsTab groups={[ACTIVE, ARCHIVED]} users={[]} products={[]} />, {
    wrapper: Wrapper,
  });
}

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

describe("GroupsTab — filters in the page address", () => {
  beforeEach(() => {
    navigation.search = "tab=groups";
    navigation.replace.mockReset();
  });

  it("restores the archive filter and search from a shared link", () => {
    navigation.search = "tab=groups&groupsArchive=archived&groupsSearch=beta";

    renderGroups();

    expect(screen.getByText("Beta Group")).toBeInTheDocument();
    expect(screen.queryByText("Alpha Group")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
      "archived",
    );
    expect(screen.getByRole("searchbox", { name: "Search groups" })).toHaveValue("beta");
  });

  it("writes filter changes to the address and removes the default", () => {
    renderGroups();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search groups" }), {
      target: { value: "alpha" },
    });
    expect(lastQuery().get("groupsSearch")).toBe("alpha");

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by archive status" }), {
      target: { value: "archived" },
    });
    let query = lastQuery();
    expect(query.get("groupsArchive")).toBe("archived");
    expect(query.get("groupsSearch")).toBe("alpha");

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by archive status" }), {
      target: { value: "active" },
    });
    query = lastQuery();
    expect(query.get("groupsArchive")).toBeNull();
    expect(query.get("groupsSearch")).toBe("alpha");
  });

  it("ignores an unknown archive filter value", () => {
    navigation.search = "tab=groups&groupsArchive=trash";

    renderGroups();

    expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
      "active",
    );
    expect(screen.getByText("Alpha Group")).toBeInTheDocument();
    expect(screen.queryByText("Beta Group")).not.toBeInTheDocument();
  });
});
