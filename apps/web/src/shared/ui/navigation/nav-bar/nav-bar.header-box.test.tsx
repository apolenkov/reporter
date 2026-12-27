// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender, screen } from "@testing-library/react";
import type { Role } from "@weeklyreport/shared";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../../lib/auth/session-provider";

const navigationMock = vi.hoisted(() => ({
  pathname: "/reporter/report",
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigationMock.pathname,
  useSearchParams: () => navigationMock.searchParams,
}));

const useSessionMock = vi.fn();
vi.mock("../../../lib/auth/session-provider", () => ({
  useSession: () => useSessionMock() as SessionState,
}));

import { NavBar } from "./nav-bar";

function render(element: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return testingRender(element, {
    wrapper: ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

function setRole(role: Role | null, name = "Test User"): void {
  if (role === null) {
    useSessionMock.mockReturnValue({
      user: null,
      // The loading session has no resolved user or organization identity.
      organization: null,
      isLoading: true,
      isAuthenticated: false,
    });
  } else {
    useSessionMock.mockReturnValue({
      user: {
        id: "u1",
        name,
        email: "t@test.local",
        role,
        reportingGroupName: "Software Development",
      },
      // Realistic org hydration so the nav-bar renders the brand strings
      // consistently with the runtime.
      organization: {
        shortName: "Demo",
        fullName: "Example Software Department",
        timeZone: "Europe/Moscow",
      },
      isLoading: false,
      isAuthenticated: true,
    });
  }
}

function setRoute(pathname: string, query = ""): void {
  navigationMock.pathname = pathname;
  navigationMock.searchParams = new URLSearchParams(query);
}

describe("NavBar — one header box across routes", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "false");
    useSessionMock.mockReset();
    setRoute("/head/dashboard");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["head", "/head/dashboard", ""],
    ["head", "/head/report", ""],
    ["admin", "/admin", ""],
    ["head", "/pdf-exports", ""],
    ["lead", "/reports", ""],
    ["viewer", "/reports/trends", ""],
    ["lead", "/reporter/report/abc", "mode=slides"],
    ["viewer", "/reports/abc", "mode=slides"],
    [null, "/reports", ""],
  ] as const)("keeps one row for %s on %s %s", (role, path, query) => {
    setRole(role);
    setRoute(path, query);
    render(<NavBar />);
    const header = screen.getByTestId("nav-bar");
    expect(header).toHaveClass("app-header-quiet");
    expect(header.querySelector(".app-header-row")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Weekly Report/u })).toHaveClass("whitespace-nowrap");
    expect(screen.queryByTestId("nav-accent")).toBeNull();
    expect(screen.queryByTestId("nav-logout")).toBeNull();
    if (role !== null) {
      expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveClass("size-11");
      expect(screen.getByTestId("nav-identity").tagName).toBe("BUTTON");
    }
  });
});
