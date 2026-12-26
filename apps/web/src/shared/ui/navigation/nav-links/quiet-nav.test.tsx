// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role } from "@weeklyreport/shared";
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../../lib/auth/session-provider";
import { NavBar } from "../nav-bar/nav-bar";
import { isQuietLeadPage } from "./quiet-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function render(element: ReactElement) {
  const client = new QueryClient();
  return testingRender(element, {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

const useSessionMock = vi.fn();
vi.mock("../../../lib/auth/session-provider", () => ({
  useSession: () => useSessionMock() as SessionState,
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "false");
  useSessionMock.mockReturnValue({
    user: {
      id: "u1",
      name: "Test User",
      email: "t@test.local",
      role: "lead",
      reportingGroupName: "Software Development",
    },
    organization: {
      shortName: "Demo",
      fullName: "Example Software Department",
      timeZone: "Europe/Moscow",
    },
    isLoading: false,
    isAuthenticated: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isQuietLeadPage", () => {
  it.each(["/reporter/report", "/reporter/report/abc"])("steps back for a lead on %s", (path) => {
    expect(isQuietLeadPage({ role: "lead", pathname: path, mode: null })).toBe(true);
  });

  it.each(["head", "admin"] as const)("steps back for the %s on the dashboard", (role) => {
    expect(isQuietLeadPage({ role, pathname: "/head/dashboard", mode: null })).toBe(true);
  });

  it.each(["head", "admin"] as const)("steps back for the %s on a week's report", (role) => {
    expect(isQuietLeadPage({ role, pathname: "/head/report/abc", mode: null })).toBe(true);
  });

  it("steps back for the viewer on one report", () => {
    expect(isQuietLeadPage({ role: "viewer", pathname: "/reports/abc", mode: null })).toBe(true);
  });

  it.each([
    ["viewer", "/reports", null],
    ["viewer", "/reports/trends", null],
    ["viewer", "/reports/latest", null],
    ["viewer", "/reports/abc", "slides"],
    ["head", "/head/report", null],
    ["head", "/head/report/abc", "slides"],
    ["viewer", "/head/report/abc", null],
    ["viewer", "/head/dashboard", null],
    ["lead", "/head/dashboard", null],
    ["lead", "/reporter/report", "slides"],
    ["lead", "/reports", null],
    ["lead", "/reports/trends", null],
    ["lead", "/reporter/report/abc/preview", null],
    ["head", "/reporter/report", null],
    ["admin", "/reporter/report", null],
    ["viewer", "/reporter/report", null],
    [undefined, "/reporter/report", null],
  ] satisfies (readonly [Role | undefined, string, string | null])[])(
    "keeps the usual header for %s on %s in mode %s",
    (role, pathname, mode) => {
      expect(isQuietLeadPage({ role, pathname, mode })).toBe(false);
    },
  );
});

describe("quiet header", () => {
  it("has one identity button and no accent line", () => {
    render(<NavBar appearance="quiet" />);

    expect(screen.getAllByTestId("nav-identity")).toHaveLength(1);
    expect(screen.getByTestId("nav-identity").tagName).toBe("BUTTON");
    // The dots say that the name opens a menu.
    expect(
      within(screen.getByTestId("nav-identity")).getByTestId("nav-identity-more"),
    ).toBeVisible();
    expect(screen.queryByTestId("nav-accent")).not.toBeInTheDocument();
  });

  it("has the identity in the server markup", () => {
    const html = renderToString(<NavBar appearance="quiet" />);

    expect(html.split('data-testid="nav-identity"')).toHaveLength(2);
  });

  it.each([
    ["quiet", 2],
    ["default", 1],
  ] as const)(
    "takes no press on the %s menu button until the page script works",
    (appearance, buttons) => {
      const server = document.createElement("div");
      server.innerHTML = renderToString(
        <QueryClientProvider client={new QueryClient()}>
          <NavBar appearance={appearance} />
        </QueryClientProvider>,
      );
      const triggers = (root: HTMLElement) => [
        ...root.querySelectorAll('[aria-haspopup="dialog"][aria-expanded]'),
      ];

      expect(triggers(server)).toHaveLength(buttons);
      for (const trigger of triggers(server)) expect(trigger).toBeDisabled();
      const { container } = render(<NavBar appearance={appearance} />);
      expect(triggers(container)).toHaveLength(buttons);
      for (const trigger of triggers(container)) expect(trigger).toBeEnabled();
    },
  );

  it("opens the full menu by name and gives the focus back to the name", async () => {
    const user = userEvent.setup();
    render(<NavBar appearance="quiet" />);
    const name = screen.getByTestId("nav-identity");

    await user.click(name);
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(within(menu).getByTestId("menu-identity")).toHaveTextContent("Software Development");
    expect(within(menu).getByTestId("menu-identity")).toHaveTextContent("Reporter");
    expect(within(menu).getByRole("link", { name: "History" })).toBeInTheDocument();
    expect(within(menu).getByRole("button", { name: "Sign out" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(name).toHaveFocus();
    });
  });

  it("gives the focus back to the Menu button when that one opened it", async () => {
    const user = userEvent.setup();
    render(<NavBar appearance="quiet" />);
    const button = screen.getByRole("button", { name: "Open navigation menu" });

    await user.click(button);
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(button).toHaveFocus();
    });
  });

  it("keeps the returned mark readable", () => {
    render(<NavBar appearance="quiet" leadReportNotice={{ returnedCount: 2 }} />);

    expect(
      screen.getByRole("link", { name: /Report.*2 sections returned for changes/ }),
    ).toBeInTheDocument();
  });
});
