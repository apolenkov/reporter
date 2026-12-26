import { TRPCClientError } from "@trpc/client";
import { describe, expect, it, vi } from "vitest";

import { mockReplace, mockSearchParams } from "./head-report-shell.test-support";
vi.mock("../../../slides", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../slides")>();
  return {
    ...actual,
    HeadSlidesClient: () => <div data-testid="head-slides-client-stub" />,
  };
});
vi.mock("../../../period", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../period")>();
  return {
    ...actual,
    HeadPublishLockAction: () => <div data-testid="head-publish-lock-action-stub" />,
  };
});
vi.mock("../weekly/weekly-report-page/weekly-report-page", async () => ({
  WeeklyReportPage: (await import("./head-report-shell.test-support")).WeeklyReportPageStub,
}));
vi.mock("next/link", () => ({
  // Forward className + title so the active-segment styling on ViewModeToggle is
  // observable; drop Next-only props (scroll) that <a> would reject.
  default: ({
    href,
    children,
    className,
    title,
    "aria-current": current,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
    title?: string;
    "aria-current"?: "page";
  }) => (
    <a href={href} className={className} title={title} aria-current={current}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace, refresh: vi.fn() }),
  useSearchParams: () => mockSearchParams(),
  usePathname: () => mockPathname(),
}));
vi.mock("@tanstack/react-query", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  return {
    ...actual,
    useQuery: vi.fn((opts: { queryKey?: unknown[] }) => {
      const key = opts.queryKey?.[0];
      if (key === "weeklyReport.get") {
        return makeQueryState({ data: { status: "no-period" } });
      }
      return makeQueryState({ data: { entries: [] } });
    }),
    // ExportPdfButton (rendered in the shell toolbar trailing group) calls
    // useMutation for pdfExport.request. Stub it so the shell mounts without a
    // QueryClientProvider; these tests do not exercise export behavior.
    useMutation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  };
});
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reports: {
      compiledHistory: {
        queryOptions: () => ({ queryKey: ["reports.compiledHistory"] }),
      },
    },
    weeklyReport: {
      get: {
        // Encode reportId so DISPLAYED (`{ reportId }`) and ACTIVE (`{}` → null) differ.
        queryOptions: (input?: { reportId?: string }) => ({
          queryKey: ["weeklyReport.get", input?.reportId ?? null],
        }),
      },
    },
    // ExportPdfButton calls these on render; stub so the shell mounts cleanly.
    pdfExport: {
      request: { mutationOptions: () => ({}) },
      status: {
        queryOptions: () => ({ queryKey: ["pdfExport.status"] }),
      },
    },
  }),
}));
vi.mock("../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));
// @vitest-environment jsdom
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { useQuery } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";

import { makeQueryState } from "../../../../test-utils/query-state";
import { HeadReportShell } from "./head-report-shell";
import { mockPathname, TEST_REPORT_ID } from "./head-report-shell.test-support";
describe("HeadReportShell layout — 1", () => {
  it("renders the head slides client in slides mode", () => {
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);
    expect(screen.getByTestId("head-slides-client-stub")).toBeInTheDocument();
    expect(
      screen.getByTestId("head-slides-client-stub").closest("[data-layout-key]"),
    ).toHaveAttribute("data-layout-key", "report-page");
    expect(
      screen.getByRole("heading", { name: "Summary report" }).closest("header"),
    ).toHaveAttribute("data-layout-key", "weekly-report-header");
    expect(screen.getByTestId("slides-view-tabs")).toHaveAttribute(
      "data-layout-key",
      "report-context-toolbar",
    );
  });
});
describe("HeadReportShell layout — 2", () => {
  it("slides mode drops the Open focused report link and hosts Publish", () => {
    // The deck owns navigation; the header hosts Publish.
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);
    expect(screen.queryByRole("link", { name: /open focused report/i })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Document actions" })).getByTestId(
        "head-publish-lock-action-stub",
      ),
    ).toBeInTheDocument();
  });
});
describe("HeadReportShell layout — 3", () => {
  it("hosts fullscreen beside scope controls", () => {
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    const line = screen.getByTestId("slides-view-tabs");
    expect(within(line).getByRole("button", { name: "Show full screen" })).toBeInTheDocument();
    const scope = within(line).getByRole("group", { name: "Record scope" });
    expect(within(scope).getByRole("button", { name: "By product" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(scope).getByRole("button", { name: "By reporter" })).toBeInTheDocument();
  });
});
describe("HeadReportShell slides view tabs", () => {
  it("keeps the report and slides switch inside the panel by wrapping its groups", () => {
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    const line = screen.getByTestId("slides-view-tabs");
    expect(line).toHaveClass("flex-wrap", "gap-y-2");
    expect(line.lastElementChild).toHaveClass("flex-wrap", "gap-y-2");
    expect(within(line).getByRole("navigation", { name: "Report view" })).toBeVisible();
  });

  it("links back to the report and marks the slides current, without a header slides link", () => {
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    const view = screen.getByRole("navigation", { name: "Report view" });
    expect(within(view).getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      `/head/report/${TEST_REPORT_ID}`,
    );
    expect(within(view).getByRole("link", { name: "Slides" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getAllByRole("link", { name: "Slides" })).toHaveLength(1);
  });
});
describe("HeadReportShell slides history failure", () => {
  it("says in the header that the period history is unavailable", () => {
    vi.mocked(useQuery).mockImplementation((opts: Parameters<typeof useQuery>[0]) =>
      opts.queryKey[0] === "weeklyReport.get"
        ? makeQueryState({ data: { status: "no-period" } })
        : makeQueryState({ data: undefined, error: new Error("boom") }),
    );
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);
    expect(screen.getByTestId("head-history-error")).toHaveTextContent(
      "Period history unavailable",
    );
  });
});
describe("HeadReportShell layout — 4", () => {
  it("reserves period navigation and document-action geometry while slides load", () => {
    vi.mocked(useQuery).mockImplementation(() =>
      makeQueryState({ data: undefined, isLoading: true }),
    );

    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    const statusSkeleton = screen.getByTestId("report-page-status-skeleton");
    expect(statusSkeleton.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
    const arrows = screen.getByTestId("head-period-navigation-skeleton");
    expect(arrows).toHaveClass("flex", "shrink-0", "items-center");
    const arrowSkeletons = Array.from(arrows.querySelectorAll('[data-slot="skeleton"]'));
    expect(arrowSkeletons).toHaveLength(2);
    for (const arrow of arrowSkeletons) {
      expect(arrow).toHaveClass("size-[var(--touch-target-min)]");
    }
    expect(
      screen
        .getByRole("group", { name: "Document actions" })
        .querySelectorAll('[data-slot="skeleton"]'),
    ).toHaveLength(2);
    expect(screen.queryByTestId("head-publish-lock-action-stub")).not.toBeInTheDocument();
  });
});
describe("HeadReportShell — context control cluster — 5", () => {
  function wireActivePeriod() {
    const impl = (opts: Parameters<typeof useQuery>[0]) => {
      const key = opts.queryKey[0];
      if (key === "weeklyReport.get") {
        return makeQueryState({
          data: {
            status: "active",
            reportId: TEST_REPORT_ID,
            periodStart: "2026-06-08T00:00:00.000Z",
            periodEnd: "2026-06-14T00:00:00.000Z",
            periodStatus: "published",
          },
        });
      }
      return makeQueryState({ data: { entries: [] } });
    };
    vi.mocked(useQuery).mockImplementation(impl);
  }
  it("renders the record scope tabs and the slides link", () => {
    wireActivePeriod();
    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="form" />);
    expect(screen.queryByTestId("report-actions-pill")).not.toBeInTheDocument();
    const scopeTabs = screen.getByRole("group", { name: "Record scope" });
    expect(within(scopeTabs).getByRole("button", { name: "By product" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("link", { name: /slides/i })).toBeInTheDocument();
  });
});
describe("HeadReportShell slides header parity", () => {
  it("keeps the week title, lifecycle line and tab title in slides mode", () => {
    document.title = "";
    const impl = (opts: Parameters<typeof useQuery>[0]) => {
      const key = opts.queryKey[0];
      if (key === "weeklyReport.get") {
        return makeQueryState({
          data: {
            status: "active",
            reportId: TEST_REPORT_ID,
            periodStart: new Date("2026-06-08T00:00:00.000Z"),
            periodEnd: new Date("2026-06-14T00:00:00.000Z"),
            weekLabel: "Week 24",
            periodStatus: "open",
            periodState: "active",
            archived: false,
            submissionCount: 5,
            totalLeads: 10,
            leadSections: [],
            portfolioOverview: [],
            escalations: [],
            recordOmissions: { risks: 0, decisions: 0, unknown: false },
          },
        });
      }
      return makeQueryState({ data: { entries: [] } });
    };
    vi.mocked(useQuery).mockImplementation(impl);

    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    expect(screen.getByRole("heading", { level: 1, name: /June 8–\u206014/ })).toBeInTheDocument();
    const status = screen.getByTestId("report-page-status");
    expect(status).toHaveTextContent("Summary report · in progress, data will still change");
    expect(status).toHaveTextContent("Submitted 5 of 10 reporters");
    // The lead's own report of the week has a tab too, so this one says which it is.
    expect(document.title).toMatch(/^Week 24, .+ · Department report · Organization$/u);
  });
});
describe("HeadReportShell slides link that opens nothing", () => {
  it("shows that the report is not found in place of the slides header and deck", () => {
    const missing = new TRPCClientError("Invalid report link.");
    Object.defineProperty(missing, "data", { value: { code: "NOT_FOUND", httpStatus: 404 } });
    vi.mocked(useQuery).mockImplementation((opts: Parameters<typeof useQuery>[0]) =>
      opts.queryKey[0] === "weeklyReport.get"
        ? makeQueryState({ data: undefined, error: missing })
        : makeQueryState({ data: { entries: [] } }),
    );

    render(<HeadReportShell reportId={TEST_REPORT_ID} mode="slides" />);

    expect(screen.getByRole("heading", { level: 1, name: "Report not found" })).toBeInTheDocument();
    expect(screen.queryByTestId("head-slides-client-stub")).not.toBeInTheDocument();
  });
});
