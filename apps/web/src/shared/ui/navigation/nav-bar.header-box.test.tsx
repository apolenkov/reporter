// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender, screen } from "@testing-library/react";
import type { Role } from "@weeklyreport/shared";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../lib/auth/session-provider";

const navigationMock = vi.hoisted(() => ({
  pathname: "/reporter/report",
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigationMock.pathname,
  useSearchParams: () => navigationMock.searchParams,
}));

const useSessionMock = vi.fn();
vi.mock("../../lib/auth/session-provider", () => ({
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

describe("NavBar — one header box in both appearances", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "false");
    useSessionMock.mockReset();
    setRoute("/head/dashboard");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function headerParts(appearance: "default" | "quiet") {
    setRole("head");
    const { container, unmount } = render(<NavBar appearance={appearance} />);
    const header = container.querySelector('[data-testid="nav-bar"]');
    const row = header?.querySelector(".app-header-row");
    if (header === null || row === null) {
      throw new Error(`the ${appearance} header renders no app-header-row`);
    }
    return { header, row, unmount };
  }

  it("gives both appearances one row under one box rule", () => {
    const full = headerParts("default");
    full.unmount();
    const quiet = headerParts("quiet");

    // One class list on the row: one height, one edge, and one menu column
    // in the wide layout, whatever appearance the page asked for.
    expect(quiet.row.className).toBe(full.row.className);
    expect(full.header).toHaveClass("app-header-full");
    expect(quiet.header).toHaveClass("app-header-quiet");
    quiet.unmount();
  });

  it("keeps the menu trigger the same size in both appearances", () => {
    const full = headerParts("default");
    const fullTrigger = screen.getByRole("button", { name: "Open navigation menu" });
    full.unmount();
    const quiet = headerParts("quiet");
    const quietTrigger = screen.getByRole("button", { name: "Open navigation menu" });

    // The same box in the same-height row puts the menu at the same top edge.
    expect(fullTrigger).toHaveClass("size-11");
    expect(quietTrigger).toHaveClass("size-11");
    quiet.unmount();
  });

  it("keeps the brand name on one line instead of growing the header", () => {
    const full = headerParts("default");
    expect(screen.getByRole("link", { name: /Weekly Report/u })).toHaveClass("whitespace-nowrap");
    full.unmount();
  });
});
