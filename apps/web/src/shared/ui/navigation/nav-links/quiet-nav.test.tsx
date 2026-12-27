// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../../lib/auth/session-provider";
import { NavBar } from "../nav-bar/nav-bar";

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

describe("quiet header", () => {
  it("has one identity button and no accent line", () => {
    render(<NavBar />);

    expect(screen.getAllByTestId("nav-identity")).toHaveLength(1);
    expect(screen.getByTestId("nav-identity").tagName).toBe("BUTTON");
    // The dots say that the name opens a menu.
    expect(
      within(screen.getByTestId("nav-identity")).getByTestId("nav-identity-more"),
    ).toBeVisible();
    expect(screen.queryByTestId("nav-accent")).not.toBeInTheDocument();
  });

  it("has the identity in the server markup", () => {
    const html = renderToString(<NavBar />);

    expect(html.split('data-testid="nav-identity"')).toHaveLength(2);
  });

  it("enables both menu buttons only after hydration", () => {
    const buttons = 2;
    const server = document.createElement("div");
    server.innerHTML = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <NavBar />
      </QueryClientProvider>,
    );
    const triggers = (root: HTMLElement) => [
      ...root.querySelectorAll('[aria-haspopup="dialog"][aria-expanded]'),
    ];

    expect(triggers(server)).toHaveLength(buttons);
    for (const trigger of triggers(server)) expect(trigger).toBeDisabled();
    const { container } = render(<NavBar />);
    expect(triggers(container)).toHaveLength(buttons);
    for (const trigger of triggers(container)) expect(trigger).toBeEnabled();
  });

  it("opens the full menu by name and gives the focus back to the name", async () => {
    const user = userEvent.setup();
    render(<NavBar />);
    const name = screen.getByTestId("nav-identity");

    name.focus();
    await user.keyboard("{Enter}");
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
    render(<NavBar />);
    const button = screen.getByRole("button", { name: "Open navigation menu" });

    await user.click(button);
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(button).toHaveFocus();
    });
  });

  it("keeps the same desktop space for a late return without announcing an empty mark", () => {
    const { rerender } = render(<NavBar />);
    const report = screen.getByRole("link", { name: "Report" });
    const slot = report.querySelector<HTMLSpanElement>("[data-return-slot]");
    expect(slot).toHaveClass("w-12", "shrink-0");
    expect(slot).toBeEmptyDOMElement();
    expect(screen.queryByTestId("nav-returned-mark")).toBeNull();

    rerender(<NavBar leadReportNotice={{ returnedCount: 1 }} />);
    expect(screen.getByTestId("nav-returned-mark").parentElement).toBe(slot);
    expect(screen.getByRole("link", { name: "History" })).not.toContainElement(slot);
  });

  it("keeps the returned mark readable", () => {
    render(<NavBar leadReportNotice={{ returnedCount: 2 }} />);

    expect(
      screen.getByRole("link", { name: /Report.*2 sections returned for changes/ }),
    ).toBeInTheDocument();
  });
});
