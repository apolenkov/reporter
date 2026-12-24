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

  it("puts the week in the title and the document actions in the header", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"));
    await waitForReadyPage();
    const heading = screen.getByRole("heading", { level: 1, name: /^Week/ });
    const header = heading.closest("header");
    expect(header).toHaveAttribute("data-layout-key", "weekly-report-header");
    expect(heading.closest("[data-layout-key='report-page']")).not.toBeNull();
    expect(screen.queryByTestId("report-toolbar")).not.toBeInTheDocument();
  });

  it("renders a shell-supplied document action after the primary lifecycle action", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"), {
      exportAction: <a href="/custom-action">Custom action</a>,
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

  it("renders exactly one Export-PDF, on the header line (not in a toolbar)", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("published"));
    await waitForReadyPage();

    const exportButtons = screen.getAllByRole("button", {
      name: /export pdf/i,
    });
    expect(exportButtons).toHaveLength(1);

    // The single Export-PDF lives on the header line, not the bordered toolbar.
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    if (header === null) {
      throw new Error("expected the report heading to sit inside a <header>");
    }
    expect(within(header).getByRole("button", { name: /export pdf/i })).toBeInTheDocument();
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

    // The hint is a line of the header, apart from the actions.
    // The button also reads it out to a screen reader, hence the paragraph only.
    expect(
      screen.getByText(/publish requires at least one submitted section/i, { selector: "p" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "Submitted 0 of 6 reporters",
    );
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

    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "4 of 6 reporters submitted",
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
