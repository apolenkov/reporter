// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render as testingRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role, SectionReviewView } from "@weeklyreport/shared";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import type { SessionState } from "../../../lib/auth/session-provider";
import { makeTRPCProxy } from "../../../lib/trpc/trpc";
import { TRPCProxyContext } from "../../../lib/trpc/trpc-context";
import { LeadReportNavBar } from "../nav-links/lead-report-nav-bar";
import { leadReportNoticeFromSection } from "./nav-bar-model";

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

function linksInContainer(container: HTMLElement, href: string) {
  return container.querySelectorAll(`a[href="${CSS.escape(href)}"]`);
}

function expectLinkExists(container: HTMLElement, href: string): void {
  expect(linksInContainer(container, href).length).toBeGreaterThan(0);
}

function expectLinkMissing(container: HTMLElement, href: string): void {
  expect(linksInContainer(container, href)).toHaveLength(0);
}

function setRoute(pathname: string, query = ""): void {
  navigationMock.pathname = pathname;
  navigationMock.searchParams = new URLSearchParams(query);
}

function expectActiveLink(container: HTMLElement, href: string): void {
  expect(
    container.querySelectorAll(`a[href="${CSS.escape(href)}"][aria-current="page"]`).length,
  ).toBeGreaterThan(0);
}

function expectInactiveLink(container: HTMLElement, href: string): void {
  expect(
    container.querySelectorAll(`a[href="${CSS.escape(href)}"][aria-current="page"]`),
  ).toHaveLength(0);
}

describe("NavBar — role-aware visibility", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "false");
    useSessionMock.mockReset();
    setRoute("/reporter/report");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("opens the enabled development role menu with its runtime providers", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "true");
    setRole("lead");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const trpc = makeTRPCProxy(queryClient);
    queryClient.setQueryData(trpc.dev.listUsers.queryKey(), [
      {
        id: "00000000-0000-4000-8000-000000000001",
        name: "Development Head",
        email: "head@test.local",
        role: "head",
      },
    ]);
    testingRender(
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={trpc}>
          <NavBar />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );

    await userEvent.setup().click(screen.getByRole("button", { name: "Switch development role" }));

    expect(screen.getByRole("menu")).toBeVisible();
    expect(screen.getByText("Development Head")).toBeVisible();
  });

  it.each([
    { label: "/admin", hrefs: ["/admin"] as const },
    {
      label: "/head/* (Dashboard, Status)",
      hrefs: ["/head/dashboard", "/head/report"] as const,
    },
    { label: "/reporter/report", hrefs: ["/reporter/report"] as const },
  ] as const)("viewer does NOT see $label", ({ hrefs }) => {
    setRole("viewer");
    const { container } = render(<NavBar />);
    for (const href of hrefs) {
      expectLinkMissing(container, href);
    }
  });

  it("viewer sees read-only History", () => {
    setRole("viewer");
    const { container } = render(<NavBar />);
    expectLinkExists(container, "/reports");
  });

  // Viewer-only "Status" entry point that resolves the Status target via
  // /reports/latest.
  it("viewer sees a Status link to /reports/latest", () => {
    setRole("viewer");
    const { container } = render(<NavBar />);
    expectLinkExists(container, "/reports/latest");
  });

  it("non-viewer roles do not see the Status (/reports/latest) link", () => {
    for (const role of ["lead", "head", "admin"] as const) {
      setRole(role);
      const { container } = render(<NavBar />);
      expectLinkMissing(container, "/reports/latest");
    }
  });

  it("activates Status for a viewer who opened the report through Status", () => {
    setRole("viewer");
    setRoute("/reports/a0000000-0000-4000-8000-000000000001", "source=status&recovery=0");
    const { container } = render(<NavBar />);
    expectActiveLink(container, "/reports/latest");
    expectInactiveLink(container, "/reports");
  });

  it("keeps Status active when the report controls drop the marker, until the viewer leaves", () => {
    const report = "/reports/a0000000-0000-4000-8000-000000000001";
    setRole("viewer");
    setRoute(report, "source=status&recovery=0");
    const { container, rerender } = render(<NavBar />);
    setRoute(report, "mode=slides");
    rerender(<NavBar />);
    expectActiveLink(container, "/reports/latest");

    setRoute("/reports");
    rerender(<NavBar />);
    setRoute(report);
    rerender(<NavBar />);
    expectActiveLink(container, "/reports");
    expectInactiveLink(container, "/reports/latest");
  });

  it("activates History for a viewer who opened a past report from History", () => {
    setRole("viewer");
    setRoute("/reports/a0000000-0000-4000-8000-000000000001");
    const { container } = render(<NavBar />);
    expectActiveLink(container, "/reports");
    expectInactiveLink(container, "/reports/latest");
  });

  it("activates History (not Status) for a viewer on the bare /reports list", () => {
    setRole("viewer");
    setRoute("/reports");
    const { container } = render(<NavBar />);
    expectActiveLink(container, "/reports");
    expectInactiveLink(container, "/reports/latest");
  });

  // Non-regression: the head keeps History lit on a /reports/[id] detail page
  // (lead-history-summary contract — viewer-only special-casing must not leak).
  it("keeps History active for a head on a /reports/[id] detail page", () => {
    setRole("head");
    setRoute("/reports/a0000000-0000-4000-8000-000000000001");
    const { container } = render(<NavBar />);
    expectActiveLink(container, "/reports");
  });

  it("lead sees Report and History, with Slides folded into the report mode switch", () => {
    setRole("lead");
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/head/dashboard");
    expectLinkMissing(container, "/head/report");
    expectLinkExists(container, "/reporter/report");
    expectLinkMissing(container, "/reporter/slides");
    expectLinkExists(container, "/reports");
  });

  it("lead does NOT see /admin link", () => {
    setRole("lead");
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/admin");
  });

  it("head does NOT see /admin link", () => {
    setRole("head");
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/admin");
  });

  it("head sees Dashboard, Status, and History", () => {
    setRole("head");
    const { container } = render(<NavBar />);
    expectLinkExists(container, "/head/dashboard");
    expectLinkExists(container, "/head/report");
    expectLinkExists(container, "/reports");
  });

  it("activates Status on addressed /head/report/[reportId] pages", () => {
    setRole("head");
    setRoute("/head/report/a0000000-0000-4000-8000-000000000001");

    const { container } = render(<NavBar />);

    expectActiveLink(container, "/head/report");
    expectInactiveLink(container, "/head/dashboard");
  });

  it("admin sees /admin link", () => {
    setRole("admin");
    const { container } = render(<NavBar />);
    expectLinkExists(container, "/admin");
    expectLinkMissing(container, "/reports");
  });

  it.each(["head", "admin"] as const)("%s sees the /pdf-exports recovery link", (role) => {
    setRole(role);
    const { container } = render(<NavBar />);
    expectLinkExists(container, "/pdf-exports");
  });

  it.each(["lead", "viewer"] as const)("%s does NOT see the /pdf-exports link", (role) => {
    setRole(role);
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/pdf-exports");
  });

  it("names the product in the header and links it to the home page of the role", () => {
    setRole("lead");
    render(<NavBar />);

    const homeLink = screen.getByRole("link", { name: "Weekly Report — home page" });
    expect(homeLink).toHaveAttribute("href", "/reporter/report");
  });

  it("lists the home page of every role first", () => {
    const homes = {
      lead: "/reporter/report",
      head: "/head/dashboard",
      admin: "/admin",
      viewer: "/reports/latest",
    } as const;
    for (const role of ["lead", "head", "admin", "viewer"] as const) {
      setRole(role);
      const { unmount } = render(<NavBar />);
      const [first] = within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getAllByRole("link");
      expect(first).toHaveAttribute("href", homes[role]);
      unmount();
    }
  });

  it("swaps the menu button for the full menu at one breakpoint", () => {
    setRole("lead");
    render(<NavBar />);

    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveClass(
      "size-11",
      "xl:hidden",
    );
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toHaveClass(
      "hidden",
      "xl:flex",
    );
    const signOut = screen.getByRole("button", { name: "Sign out" });
    // The form around the button takes no box of its own.
    expect(signOut.closest("form")).toHaveClass("contents");
    expect(signOut.closest("form")?.parentElement).toHaveClass("hidden", "xl:flex");
  });

  it("offers the full identity, pages, language and sign-out in the menu", async () => {
    const user = userEvent.setup();
    setRole("head", "Montgomery Alexandria Catherine");
    render(<NavBar />);

    const trigger = screen.getByRole("button", { name: "Open navigation menu" });
    trigger.focus();
    await user.keyboard("{Enter}");

    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(menu).toContainElement(document.activeElement as HTMLElement);
    expect(within(menu).getByText("Montgomery Alexandria Catherine")).toBeVisible();
    expect(within(menu).getByText("Head · Demo · Software Development")).toBeVisible();
    expect(within(menu).getByRole("link", { name: "Dashboard" })).toBeVisible();
    expect(within(menu).getByRole("group", { name: "Interface language" })).toBeVisible();
    expect(within(menu).getByRole("group", { name: "Theme" })).toBeVisible();
    expect(within(menu).getByRole("button", { name: "Sign out" })).toHaveTextContent("Sign out");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes the menu when a page is chosen", async () => {
    const user = userEvent.setup();
    setRole("lead");
    render(<NavBar />);

    await user.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const link = within(screen.getByRole("dialog")).getByRole("link", { name: "History" });
    link.addEventListener("click", (event) => {
      event.preventDefault();
    });
    await user.click(link);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders exactly one navigation accent", () => {
    setRole("lead");
    const { container } = render(<NavBar />);

    expect(container.querySelectorAll('[data-testid="nav-accent"]')).toHaveLength(1);
  });

  it("renders the head role's identity label from the shared ROLE_LABEL map", () => {
    setRole("head");
    const { container } = render(<NavBar />);

    const identity = container.querySelector('[data-testid="nav-identity"]');

    expect(identity?.textContent).toContain("Head");
    expect(identity?.textContent).not.toContain("Group Head");
  });

  it("null session (still loading) renders NO role-gated links", () => {
    setRole(null);
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/admin");
    expectLinkMissing(container, "/head/dashboard");
    expectLinkMissing(container, "/reporter/report");
  });

  it("renders its internal layout skeleton while the session is loading", () => {
    setRole(null);
    const { container } = render(<NavBar />);

    expect(screen.getByRole("link", { name: "Weekly Report — home page" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(container.querySelector('[aria-label="Main navigation"]')).toBeEmptyDOMElement();
    expect(container.querySelectorAll('div[aria-hidden="true"]')).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Open navigation menu" })).not.toBeInTheDocument();
  });

  it("hidden links are absent from the DOM (filtered before render — not CSS-hidden)", () => {
    // A hostile viewer reading the rendered HTML must see no enumeration of
    // /admin or /head routes — absence from the DOM is the proof.
    setRole("viewer");
    const { container } = render(<NavBar />);
    expectLinkMissing(container, "/admin");
    expectLinkMissing(container, "/head/dashboard");
    expectLinkMissing(container, "/head/report");
    expectLinkMissing(container, "/reporter/report");
  });

  it("keeps History active on the reports page", () => {
    setRole("head");
    setRoute("/reports", "");

    const { container } = render(<NavBar />);

    expectActiveLink(container, "/reports");
    expectInactiveLink(container, "/head/dashboard");
  });

  it("does not activate History on report analytics routes", () => {
    setRole("viewer");
    setRoute("/reports/trends");

    const { container } = render(<NavBar />);

    expectInactiveLink(container, "/reports");
  });

  it("gives /reports/trends its own nav destination for every role", () => {
    for (const role of ["lead", "head", "admin", "viewer"] as const) {
      setRole(role);
      setRoute("/reports/trends");

      const { container, unmount } = render(<NavBar />);

      expectLinkExists(container, "/reports/trends");
      expectActiveLink(container, "/reports/trends");
      unmount();
    }
  });
});

describe("NavBar — returned section mark", () => {
  const returnedReview = (isCurrent: boolean): SectionReviewView => ({
    reviewerId: "99999999-9999-4999-8999-999999999999",
    reviewerName: "Head",
    verdict: "changes_requested",
    judgedVersion: 1,
    isCurrent,
    comment: "Clarify the delivery outcome.",
    createdAt: new Date("2026-07-01T00:00:00Z"),
  });

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEV_ROLE_SWITCHER", "false");
    useSessionMock.mockReset();
    setRoute("/reporter/report");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("derives the returned count from current returned reviews and clears it after resubmission", () => {
    const section = makeReportSectionFixture({
      reviews: [returnedReview(true), returnedReview(true), returnedReview(false)],
    });
    const edited = {
      ...section,
      version: 2,
      reviews: [{ ...returnedReview(false), isReturnPending: true }],
    };
    const resubmitted = makeReportSectionFixture({
      ...edited,
      status: "submitted",
      submittedAt: new Date(),
      version: 3,
    });
    expect(leadReportNoticeFromSection(edited)).toEqual({ returnedCount: 1 });
    expect(leadReportNoticeFromSection(section)).toEqual({ returnedCount: 1 });
    expect(leadReportNoticeFromSection(resubmitted)).toBeNull();
  });

  it("marks the Report item in desktop and mobile menus from the typed prop", async () => {
    setRole("lead");
    render(<NavBar leadReportNotice={{ returnedCount: 2 }} />);

    const reportLink = screen.getByRole("link", {
      name: /Report.*2 sections returned for changes/,
    });
    const mark = within(reportLink).getByTestId("nav-returned-mark");
    expect(mark).toHaveTextContent("2");
    expect(mark.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    await userEvent.setup().click(screen.getByRole("button", { name: "Open navigation menu" }));
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(within(menu).getByTestId("nav-returned-mark")).toHaveTextContent("2");
  });

  it("does not mark other navigation items or roles", () => {
    setRole("lead");
    const { container } = render(<NavBar leadReportNotice={{ returnedCount: 1 }} />);
    expect(container.querySelectorAll('[data-testid="nav-returned-mark"]')).toHaveLength(1);
    expect(
      container.querySelector('a[href="/reports"] [data-testid="nav-returned-mark"]'),
    ).toBeNull();

    setRole("head");
    const { container: headContainer, unmount } = render(
      <NavBar leadReportNotice={{ returnedCount: 1 }} />,
    );
    expect(headContainer.querySelector('[data-testid="nav-returned-mark"]')).toBeNull();
    unmount();
  });

  it("uses the existing active-section query for the lead and drops the mark after resubmission", async () => {
    setRole("lead");
    const active = {
      current: makeReportSectionFixture({ reviews: [returnedReview(true)] }),
    };
    const { proxy } = createMockTRPC([
      { path: ["reports", "getActive"], query: () => active.current },
    ]);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    testingRender(
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>
          <LeadReportNavBar />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId("nav-returned-mark")).toHaveTextContent("1");
    const resubmitted = makeReportSectionFixture({
      status: "submitted",
      submittedAt: new Date(),
      version: 2,
      reviews: [returnedReview(false)],
    });
    active.current = resubmitted;
    act(() => {
      queryClient.setQueryData([["reports", "getActive"]], resubmitted);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("nav-returned-mark")).not.toBeInTheDocument();
    });
  });
});
