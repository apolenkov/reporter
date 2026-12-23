// Header and toolbar composition through the page harness.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitForElementToBeRemoved, within } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { logClientError } from "../../../../../shared/lib/errors/client-error-reporting";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";

// We mock cache-keys to verify invalidation cascade without actually inspecting
// react-query internals.
vi.mock("../../../../../shared/lib/query/cache-keys", () => ({
  invalidateDashboard: vi.fn(),
  invalidateLeadForm: vi.fn(),
  invalidateLeadHistory: vi.fn(),
  invalidatePeriodLifecycle: vi.fn(),
  invalidateReview: vi.fn(),
}));

// Mock toast so we can assert success/error feedback.
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]): void => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]): void => {
      toastError(...args);
    },
    info: vi.fn(),
  },
}));

vi.mock("../../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));

// Mock Next.js navigation hooks consumed by the fallback PeriodNavigator. We
// don't drive route changes in these tests — just neutralize the hook calls.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { makeWeeklyReportData } from "../tests/weekly-report-page-harness";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import { WeeklyReportPage } from "./weekly-report-page";

async function waitForReadyPage(): Promise<void> {
  await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
}

describe("WeeklyReportPage — async Export PDF button role gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  // The page exposes the shared export control to non-lead report viewers.
  it.each(["head", "admin", "viewer"] as const)(
    "renders the async Export PDF button for %s",
    async (role) => {
      renderWeeklyReportPage(makeWeeklyReportData("published"), { role });
      expect(await screen.findByRole("button", { name: /export pdf/i })).toBeInTheDocument();
    },
  );
});

// The page splits controls by axis: document actions render on the page header
// line (DocumentActionGroup), and the bordered ReportToolbar holds only the
// single Context-control bar below the header. Department context is a header
// label, not a toolbar control, so the default toolbar carries no center label.
describe("WeeklyReportPage — shared period toolbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it("renders document actions on the header line and the context bar below it", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"));
    await waitForReadyPage();
    const heading = screen.getByRole("heading", { name: /summary report/i });
    // The bordered toolbar IS the Context-control bar (one labeled group).
    const toolbar = screen.getByTestId("report-toolbar");
    expect(toolbar).toBeInTheDocument();
    expect(toolbar).toHaveAttribute("aria-label", "Context controls");
    expect(toolbar).toHaveAttribute("data-layout-key", "report-context-toolbar");
    expect(heading.closest("header")).toHaveAttribute("data-layout-key", "weekly-report-header");
    expect(heading.closest("[data-layout-key='report-page']")).not.toBeNull();
    // Document actions live on the header line, NOT inside the toolbar.
    const docGroup = screen.getByRole("group", { name: "Document actions" });
    expect(heading.closest("header")).toHaveClass("lg:grid", "lg:grid-cols-[minmax(0,1fr)_auto]");
    expect(docGroup).toHaveClass("justify-start", "sm:justify-end");
    expect(within(toolbar).queryByRole("group", { name: "Document actions" })).toBeNull();
    // Focus order: the document-action group precedes the context bar in the DOM.
    expect(
      docGroup.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // The toolbar sits BELOW the page header row.
    expect(
      heading.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("renders shell-composed context controls in the bottom row (full override)", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"), {
      contextControls: <div data-testid="shell-context" />,
    });
    await waitForReadyPage();
    const contextRow = screen.getByRole("group", { name: "Context controls" });
    expect(within(contextRow).getByTestId("shell-context")).toBeInTheDocument();
  });

  it("renders a shell-supplied document action after the primary lifecycle action", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"), {
      documentActionsLeading: <a href="/custom-action">Custom action</a>,
    });
    const customAction = await screen.findByRole("link", {
      name: /custom action/i,
    });
    const publish = screen.getByRole("button", { name: "Publish" });
    expect(
      publish.compareDocumentPosition(customAction) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("WeeklyReportPage — Export-PDF relocation + publish hint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it("renders exactly one Export-PDF, on the header line (not inside the toolbar)", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("published"));
    await waitForReadyPage();

    const exportButtons = screen.getAllByRole("button", {
      name: /export pdf/i,
    });
    expect(exportButtons).toHaveLength(1);

    // The single Export-PDF lives on the header line, not the bordered toolbar.
    const header = screen.getByRole("heading", { name: /summary report/i }).closest("header");
    if (header === null) {
      throw new Error("expected the report heading to sit inside a <header>");
    }
    expect(within(header).getByRole("button", { name: /export pdf/i })).toBeInTheDocument();
    const toolbar = screen.getByTestId("report-toolbar");
    expect(within(toolbar).queryByRole("button", { name: /export pdf/i })).not.toBeInTheDocument();
  });

  it("shows the publish precondition hint on the status row, NOT the action row", async () => {
    renderWeeklyReportPage({
      ...makeWeeklyReportData("open", {
        portfolioOverview: [],
        leadSections: [],
      }),
      submissionCount: 0,
    });
    await waitForReadyPage();

    // The spec pins PLACEMENT: the hint shares the status-pill cluster and must
    // NOT sit in the action cluster. Discriminate the two divs explicitly.
    // 1) Same container as the status pill ("Live · X of Y submitted...").
    const lifecycle = screen.getByText("Live");
    const statusPill = lifecycle.parentElement;
    const statusRow = statusPill?.parentElement;
    if (statusPill === null || statusRow === null || statusRow === undefined) {
      throw new Error("expected the status pill to have a parent row");
    }
    expect(statusPill).toHaveTextContent(
      /Live · 0 of 6 reporters submitted\. Data may still change/i,
    );
    expect(
      within(statusRow).getByText(/publish requires at least one submitted section/i),
    ).toBeInTheDocument();
    // 2) NOT inside the publish button's action container.
    const publishButton = screen.getByRole("button", {
      name: /nothing to publish/i,
    });
    const actionRow = publishButton.parentElement;
    if (actionRow === null) {
      throw new Error("expected the publish button to have a parent row");
    }
    expect(
      within(actionRow).queryByText(/publish requires at least one submitted section/i, {
        ignore: ".sr-only",
      }),
    ).not.toBeInTheDocument();
  });

  it("hides Export PDF until the period is published", async () => {
    for (const periodStatus of ["open", "reopened"] as const) {
      const rendered = renderWeeklyReportPage(makeWeeklyReportData(periodStatus), {
        role: "head",
      });
      await waitForReadyPage();
      expect(screen.queryByRole("button", { name: /export pdf/i })).not.toBeInTheDocument();
      rendered.unmount();
    }
  });

  it("keeps the primary action first in markup and full width on phones with centred secondary labels", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("published"), { role: "head" });
    await waitForReadyPage();

    const docGroup = screen.getByRole("group", { name: "Document actions" });
    const slots = Array.from(docGroup.children);
    const reopen = screen.getByRole("button", { name: /reopen period/i });
    expect(reopen.parentElement).toHaveClass("max-sm:col-span-full", "max-sm:[&>button]:w-full");
    expect(reopen.parentElement).not.toHaveClass("max-sm:order-1");
    expect(reopen).toHaveClass("justify-center");

    const exportButton = screen.getByRole("button", { name: /export pdf/i });
    expect(slots[0]).toContainElement(reopen);
    expect(slots[1]).toContainElement(exportButton);
    expect(slots[1]).toHaveClass("max-sm:col-span-full");

    const archive = screen.getByRole("button", { name: /archive this report/i });
    expect(archive).toHaveClass("justify-center");
    expect(slots[2]).toContainElement(archive);
    expect(slots[2]).toHaveClass("max-sm:col-span-full");
    expect(slots.every((slot) => !slot.className.includes("order-"))).toBe(true);

    const statusBadge = screen.getByText("Published").parentElement;
    if (!(statusBadge instanceof HTMLElement)) throw new TypeError("expected status badge");
    expect(statusBadge).toHaveTextContent(/Published · 4 of 6 reporters submitted/i);
    expect(statusBadge).not.toHaveClass("whitespace-nowrap");
    expect(within(statusBadge).getByText("4 of 6 reporters submitted")).toHaveClass(
      "whitespace-nowrap",
    );
  });

  it("keeps an open period's publish control first on phones", async () => {
    renderWeeklyReportPage(
      {
        ...makeWeeklyReportData("open", {
          portfolioOverview: [],
          leadSections: [],
        }),
        submissionCount: 0,
      },
      { role: "head" },
    );
    await waitForReadyPage();

    const publish = screen.getByRole("button", { name: /nothing to publish/i });
    const docGroup = screen.getByRole("group", { name: "Document actions" });
    expect(docGroup.firstElementChild).toContainElement(publish);
    expect(publish.parentElement).toHaveClass("max-sm:col-span-full", "max-sm:[&>button]:w-full");
    expect(publish.parentElement).not.toHaveClass("max-sm:order-1");
    expect(publish).toHaveClass("justify-center");
    expect(screen.queryByRole("button", { name: /export pdf/i })).not.toBeInTheDocument();
  });

  it("hides the publish hint from the viewer (no publish capability)", async () => {
    renderWeeklyReportPage(
      {
        ...makeWeeklyReportData("open", {
          portfolioOverview: [],
          leadSections: [],
        }),
        submissionCount: 0,
      },
      { role: "viewer" },
    );
    await waitForReadyPage();
    expect(
      screen.queryByText(/publish requires at least one submitted section/i),
    ).not.toBeInTheDocument();
  });
});

// A load failure (e.g. a malformed reportId → 400 BAD_REQUEST) must render a
// distinct invalid-link state, NOT the misleading "No active reporting period"
// empty-state.
describe("WeeklyReportPage — load-failure state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  function makeBadRequestError(): TRPCClientError<never> {
    // Mirrors the live shape: a malformed reportId fails the UUID check and
    // tRPC serializes the Zod issues array into error.message with a
    // BAD_REQUEST / httpStatus 400 data envelope.
    const error = new TRPCClientError<never>("Invalid UUID");
    Object.defineProperty(error, "data", {
      value: { code: "BAD_REQUEST", httpStatus: 400 },
      configurable: true,
    });
    return error;
  }

  function renderFailingPage() {
    const { proxy } = createMockTRPC([
      {
        path: ["weeklyReport", "get"],
        query: () => {
          throw makeBadRequestError();
        },
      },
      { path: ["period", "publish"], mutation: true },
      { path: ["period", "reopen"], mutation: true },
      { path: ["pdfExport", "request"], mutation: true },
      { path: ["pdfExport", "status"], query: null },
      { path: ["archive", "archiveReport"], mutation: true },
      { path: ["archive", "unarchiveReport"], mutation: true },
    ]);

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={qc}>
          <SessionContext.Provider
            value={{
              user: {
                id: "head-user-id",
                name: "Test User",
                email: "test.user@example.com",
                role: "head",
              },
              organization: null,
              isLoading: false,
              isAuthenticated: true,
            }}
          >
            <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
          </SessionContext.Provider>
        </QueryClientProvider>
      );
    }

    return render(<WeeklyReportPage reportId="not-a-uuid" />, {
      wrapper: Wrapper,
    });
  }

  it("shows an invalid-link state, not the no-period empty-state", async () => {
    renderFailingPage();

    expect(await screen.findByText(/report not found/i)).toBeInTheDocument();
    expect(screen.getByText(/has not opened yet, or the link is out of date/)).toBeInTheDocument();
    // The misleading no-period copy MUST NOT appear on a load failure.
    expect(screen.queryByText(/no open period/i)).not.toBeInTheDocument();
    expect(logClientError).toHaveBeenCalledWith(
      "weeklyReport.get.load_failed",
      expect.objectContaining({ message: "Invalid UUID" }),
      {
        component: "WeeklyReportPage",
        procedure: "weeklyReport.get",
        reportId: "not-a-uuid",
        authorId: null,
      },
    );
  });
});
