import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  pathname: "/admin",
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { useUrlFilters } from "./use-url-filters";

const FIELDS = [
  { name: "search", param: "usersSearch", fallback: "" },
  { name: "role", param: "usersRole", fallback: "all", allowedValues: ["all", "lead", "head"] },
  { name: "status", param: "usersStatus", fallback: "active", allowedValues: ["active", "all"] },
] as const;

describe("useUrlFilters", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("clears the whole selection in one navigation and preserves other tabs", () => {
    navigation.search = "tab=users&usersSearch=alice&usersRole=head&groupsSearch=keep";
    const { result } = renderHook(() => useUrlFilters(FIELDS));
    act(() => {
      result.current.resetFilters({ status: "all" });
    });
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin?tab=users&groupsSearch=keep&usersStatus=all",
      { scroll: false },
    );
    expect(result.current.values).toEqual({ search: "", role: "all", status: "all" });
  });

  it("reads tab values from the address and drops unknown values", () => {
    navigation.search = "tab=users&usersRole=lead&usersStatus=bogus&usersSearch=alice";

    const { result } = renderHook(() => useUrlFilters(FIELDS));

    expect(result.current.values).toEqual({
      search: "alice",
      role: "lead",
      status: "active",
    });
  });

  it("ignores a repeated scalar parameter", () => {
    navigation.search = "usersRole=lead&usersRole=head";

    const { result } = renderHook(() => useUrlFilters(FIELDS));

    expect(result.current.values.role).toBe("all");
  });

  it("writes canonical tab parameters and removes defaults", () => {
    navigation.search = "tab=users&usersRole=bogus&tag=keep";
    const { result } = renderHook(() => useUrlFilters(FIELDS));

    act(() => {
      result.current.setFilter("status", "all");
    });
    act(() => {
      result.current.setFilter("search", "alice");
    });

    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin?tab=users&tag=keep&usersSearch=alice&usersStatus=all",
      { scroll: false },
    );
    expect(result.current.values).toMatchObject({ search: "alice", status: "all" });
  });

  it("keeps an optimistic value until the address catches up", () => {
    const { result, rerender } = renderHook(() => useUrlFilters(FIELDS));

    act(() => {
      result.current.setFilter("role", "lead");
    });
    expect(result.current.values.role).toBe("lead");

    rerender();
    expect(result.current.values.role).toBe("lead");

    navigation.search = "usersRole=lead";
    rerender();
    expect(result.current.values.role).toBe("lead");
  });

  it("normalizes an unknown value away when a filter changes", () => {
    navigation.search = "usersRole=bogus";
    const { result } = renderHook(() => useUrlFilters(FIELDS));

    act(() => {
      result.current.setFilter("status", "all");
    });

    expect(navigation.replace).toHaveBeenLastCalledWith("/admin?usersStatus=all", {
      scroll: false,
    });
  });

  it("follows an external address change", () => {
    navigation.search = "usersRole=lead";
    const { result, rerender } = renderHook(() => useUrlFilters(FIELDS));

    navigation.search = "usersRole=head";
    rerender();

    expect(result.current.values.role).toBe("head");
  });

  it("drops typed input when a link opens the same tab without parameters", () => {
    const { result, rerender } = renderHook(() => useUrlFilters(FIELDS));

    act(() => {
      result.current.setFilter("search", "alice");
    });
    expect(result.current.values.search).toBe("alice");

    navigation.search = "usersSearch=alice";
    rerender();
    navigation.search = "";
    rerender();

    expect(result.current.values.search).toBe("");
  });
});
