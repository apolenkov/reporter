// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import type { PeriodStatus } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeWeeklyReportFixture } from "../../../test-utils/report-section-fixtures";

function periodStateFor(
  archived: boolean,
  periodStatus: PeriodStatus,
): "archived" | "published" | "open" {
  if (archived) return "archived";
  if (periodStatus === "published") return "published";
  return "open";
}

const queryState = vi.hoisted<{
  periodStatus: PeriodStatus;
  archived: boolean;
}>(() => ({
  periodStatus: "open",
  archived: false,
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn((options: { queryKey?: readonly unknown[] }) => {
    const key = options.queryKey?.[0];
    if (key === "weeklyReport.get") {
      return {
        data: {
          status: "active",
          ...makeWeeklyReportFixture({
            reportId: "report-001",
            periodStart: new Date("2026-06-08T00:00:00.000Z"),
            periodEnd: new Date("2026-06-14T00:00:00.000Z"),
            periodState: periodStateFor(queryState.archived, queryState.periodStatus),
            periodStatus: queryState.periodStatus,
            archived: queryState.archived,
            submissionCount: 6,
            totalLeads: 8,
          }),
        },
        isError: false,
        error: null,
      };
    }
    if (key === "reports.compiledHistory") {
      return { data: { entries: [] }, isError: false, error: null };
    }
    // An unintended query or changed key must fail loudly, not be absorbed
    // as an empty successful payload.
    throw new Error(`Unexpected query key in viewer authority mock: ${String(key)}`);
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/reports/report-001",
}));

vi.mock("../../../shared/lib/auth/session-provider", async () => ({
  SessionContext: (await import("react")).createContext(null),
  useSession: () => ({ user: { role: "viewer" } }),
}));

vi.mock("../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reports: {
      compiledHistory: {
        queryOptions: () => ({ queryKey: ["reports.compiledHistory"] }),
      },
    },
    weeklyReport: {
      get: {
        queryOptions: () => ({ queryKey: ["weeklyReport.get"] }),
      },
    },
  }),
}));

vi.mock("../../../shared/lib/errors/client-error-reporting", () => ({
  getClientErrorDetails: () => ({ isInvalidLink: false }),
}));

vi.mock("../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state", () => ({
  useReportShellUrlState: () => ({
    buildQuery: ({ mode }: { mode?: string | null }) => (mode === "slides" ? "?mode=slides" : ""),
    includeArchive: false,
    setIncludeArchive: vi.fn(),
    scope: "product",
    setScope: vi.fn(),
  }),
}));

vi.mock("../../../shared/ui/report-shell/report-breadcrumb/report-toolbar", () => ({
  DocumentActionGroup: ({ children }: { children: React.ReactNode }) => (
    <div role="group" aria-label="Document actions">
      {children}
    </div>
  ),
  ReportToolbar: ({ contextControls }: { contextControls?: React.ReactNode }) => (
    <div role="group" aria-label="Context controls">
      {contextControls}
    </div>
  ),
}));

vi.mock("../../../shared/ui/report-shell/archive-toggle", () => ({
  ArchiveToggle: () => <span>Archive filter</span>,
}));

vi.mock("../../period", () => ({
  PeriodNavigator: () => null,
}));

vi.mock("../../pdf-export", () => ({
  ExportPdfButton: () => <button type="button">Export PDF</button>,
}));

vi.mock("../../slides", () => ({
  HeadSlidesClient: () => <div>Slides deck</div>,
  SlideFullscreenButton: () => <button type="button">Show full screen</button>,
  SlideSkeleton: () => <div>Loading slides</div>,
  useSlidesPreload: () => undefined,
}));

vi.mock("../../report-pages", async () => ({
  SlidesPage: (await import("../../report-pages/ui/head/slides-page")).SlidesPage,
  buildReportPageControls: (await import("../../report-pages/ui/report-page/report-page-controls"))
    .buildReportPageControls,
  useReportPublication: (
    await import("../../report-pages/ui/report-summary/use-report-publication")
  ).useReportPublication,
  useReportDocumentTitle: () => undefined,
  WeeklyReportPage: (
    await import("../../report-pages/ui/weekly/weekly-report-page/weekly-report-page")
  ).WeeklyReportPage,
}));

vi.mock("../../report-pages/ui/weekly/use-weekly-report-page", () => ({
  useWeeklyReportPage: () => ({
    kind: "ready",
    reportId: "report-001",
    periodStatus: queryState.periodStatus,
    archived: queryState.archived,
    periodLabel: "Week 24, Jun 8–14, 2026",
    submitted: 6,
    total: 8,
    canMutatePeriod: false,
    recordOmissions: { risks: 0, decisions: 0, unknown: false },
    shownRecordOmissions: { risks: 0, decisions: 0, unknown: false },
    periods: [],
    handlers: { setSubmissionFilter: vi.fn() },
    accordion: { products: [] },
  }),
}));

vi.mock("../../report-pages/ui/weekly/weekly-report-content/weekly-report-content", () => ({
  ReportContent: () => null,
}));

vi.mock("../../report-pages/ui/weekly/weekly-report-content/weekly-report-page-content", () => ({
  AcknowledgeSurface: () => null,
  CenteredNotice: () => null,
  ToolbarExportControl: () => null,
}));

import { ViewerReportShell } from "./viewer-report-shell";

const AUTHORITY_CASES = [
  { periodStatus: "open" },
  { periodStatus: "reopened" },
  { periodStatus: "published" },
] as const;

const MODES = ["form", "slides"] as const;

const STATUS_PHRASES = {
  open: "Summary report · in progress, data will still change",
  reopened: "Summary report · reopened, data will still change",
  published: "Summary report · Published · 6 of 8 reporters submitted",
} as const;

const FORM_TITLE = "Week 24, Jun 8–14, 2026";

function expectAuthority(periodStatus: (typeof AUTHORITY_CASES)[number]["periodStatus"]) {
  const status = screen.getByTestId("report-page-status");
  expect(status).toBeVisible();
  expect(status).toHaveTextContent(STATUS_PHRASES[periodStatus]);
  if (periodStatus !== "published") {
    expect(status).toHaveTextContent("Submitted 6 of 8 reporters");
  }
  expect(screen.queryByText("Working report — includes drafts")).not.toBeInTheDocument();
  expect(screen.queryByText("Draft")).not.toBeInTheDocument();
}

beforeEach(() => {
  vi.clearAllMocks();
  queryState.archived = false;
});

describe.each(AUTHORITY_CASES)(
  "ViewerReportShell — $periodStatus authority",
  ({ periodStatus }) => {
    it.each(MODES)("labels the %s header without mutation controls", (mode) => {
      queryState.periodStatus = periodStatus;
      render(<ViewerReportShell reportId="report-001" mode={mode} />);

      const title = mode === "form" ? FORM_TITLE : /June 8/;
      expect(screen.getByRole("heading", { name: title })).toBeVisible();
      expectAuthority(periodStatus);
      expect(
        screen.queryByRole("button", {
          name: /edit|submit|publish|reopen|move.*archive/i,
        }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
      if (mode === "slides") expect(screen.getByText("Slides deck")).toBeVisible();
    });
  },
);

it("keeps the archived document lifecycle and submission ratio without another status badge", () => {
  queryState.periodStatus = "published";
  queryState.archived = true;
  render(<ViewerReportShell reportId="report-001" mode="form" />);

  const status = screen.getByTestId("report-page-status");
  expect(status).toBeVisible();
  expect(status).toHaveTextContent("Summary report · Archived · 6 of 8 reporters submitted");
  expect(status).not.toHaveTextContent("Published");
});

describe("ViewerReportShell slides tabs", () => {
  // A read-only surface must not label its non-slides view as an edit action.
  it("offers the report and the slides as tabs, the slides current", () => {
    render(<ViewerReportShell reportId="report-001" mode="slides" />);
    const view = screen.getByRole("navigation", { name: "Report view" });
    const report = within(view).getByRole("link", { name: "Report" });
    expect(report).toHaveAttribute("href", "/reports/report-001");
    expect(report).not.toHaveAttribute("aria-current");
    expect(within(view).getByRole("link", { name: "Slides" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByRole("link", { name: /edit/i })).not.toBeInTheDocument();
  });

  it("puts the scope tabs and the show button on the slides line, under the week", () => {
    render(<ViewerReportShell reportId="report-001" mode="slides" />);
    const line = screen.getByTestId("slides-view-tabs");
    expect(within(line).getByRole("button", { name: "By product" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(line).getByRole("button", { name: "By reporter" })).toBeInTheDocument();
    expect(within(line).getByRole("button", { name: "Show full screen" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: /June 8–\u206014/ })).toBeInTheDocument();
  });
});
