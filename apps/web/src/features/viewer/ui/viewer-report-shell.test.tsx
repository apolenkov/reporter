// @vitest-environment jsdom
// Read-only shell pins toolbar authority and one-shot NOT_FOUND recovery;
// other failures remain terminal.

import "@testing-library/jest-dom/vitest";

import { useQuery } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeQueryState } from "../../../test-utils/query-state";

const { mockCurrentRole, mockSessionLoading } = vi.hoisted(() => ({
  mockCurrentRole: vi.fn<() => "admin" | "head" | "lead" | "viewer" | null>(() => "viewer"),
  mockSessionLoading: vi.fn<() => boolean>(() => false),
}));

vi.mock("../../../shared/lib/auth/session-provider", async () => ({
  SessionContext: (await import("react")).createContext(null),
  useOrganizationTimeZone: () => "Europe/Moscow",
  useSession: () => {
    const role = mockCurrentRole();
    return {
      user: role === null ? null : { role },
      isLoading: mockSessionLoading(),
    };
  },
}));

vi.mock("../../slides", () => ({
  HeadSlidesClient: (props: { enableActivity?: boolean }) => (
    <div data-testid="slides-client-stub" data-enable-activity={String(props.enableActivity)} />
  ),
  SlideFullscreenButton: () => <button type="button">Show full screen</button>,
  useSlidesPreload: () => undefined,
}));

vi.mock("../../report-pages", async () => {
  const [{ ReportPageHeader }, { ReportPageTabs }, { useReportPublication }] = await Promise.all([
    import("../../report-pages/ui/report-page/report-page-header"),
    import("../../report-pages/ui/report-page/report-page-tabs"),
    import("../../report-pages/ui/report-summary/use-report-publication"),
  ]);
  return {
    SlidesPage: (await import("../../report-pages/ui/head/slides-page")).SlidesPage,
    useReportPublication,
    useReportDocumentTitle: () => undefined,
    buildReportPageControls: (
      await import("../../report-pages/ui/report-page/report-page-controls")
    ).buildReportPageControls,
    // The page without its data: the real header and tabs over the shell's controls.
    WeeklyReportPage: ({
      exportAction,
      controls,
      publication,
    }: {
      exportAction?: React.ReactNode;
      controls?: import("../../report-pages/ui/report-page/report-page-controls").ReportPageControls;
      publication?: { readonly publishedAt: Date; readonly publishedByName?: string };
    }) => (
      <div data-testid="weekly-report-page-stub">
        <span data-testid="weekly-publication">
          {publication
            ? `${publication.publishedAt.toISOString()}|${publication.publishedByName ?? ""}`
            : "none"}
        </span>
        <ReportPageHeader
          periodStart={undefined}
          periodLabel="Summary report"
          controls={controls}
          status={{ periodStatus: "published", archived: false, submitted: 0, total: 0 }}
          hint={undefined}
          actions={exportAction}
        />
        <ReportPageTabs controls={controls} review={undefined} />
      </div>
    ),
  };
});

vi.mock("next/link", () => ({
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

const mockPathname = vi.fn(() => "/reports/test-report-001");
const mockSearchParams = vi.fn(() => new URLSearchParams());
const mockReplace = vi.fn();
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
        return {
          data: {
            status: "active",
            reportId: "test-report-001",
            periodStart: new Date("2026-06-08T00:00:00.000Z"),
            periodEnd: "2026-06-14T00:00:00.000Z",
            periodStatus: "published",
          },
          isLoading: false,
          isError: false,
          error: null,
        };
      }
      return { data: { entries: [] }, isLoading: false, isError: false };
    }),
    useMutation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  };
});

// The shell is the only consumer of getClientErrorDetails in this render tree
// (WeeklyReportPage is stubbed). Mock it so the recovery tests can flag an
// invalid-link NOT_FOUND without constructing a real TRPCClientError.
vi.mock("../../../shared/lib/errors/client-error-reporting", () => ({
  getClientErrorDetails: (error: unknown) => ({
    isInvalidLink: (error as { data?: { code?: string } } | null)?.data?.code === "NOT_FOUND",
  }),
  logClientError: () => undefined,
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
        queryOptions: (input?: { reportId?: string }) => ({
          queryKey: ["weeklyReport.get", input?.reportId ?? null],
        }),
      },
    },
    pdfExport: {
      request: { mutationOptions: () => ({}) },
      status: { queryOptions: () => ({ queryKey: ["pdfExport.status"] }) },
    },
  }),
}));

import { ViewerReportShell } from "./viewer-report-shell";
import { REPORT_ID } from "./viewer-report-shell.fixtures";

afterEach(() => {
  mockCurrentRole.mockReset();
  mockCurrentRole.mockReturnValue("viewer");
  mockSessionLoading.mockReset();
  mockSessionLoading.mockReturnValue(false);
  mockPathname.mockReturnValue("/reports/test-report-001");
  mockSearchParams.mockReturnValue(new URLSearchParams());
  mockReplace.mockReset();
  // mockReset (not mockClear) so a test-installed persistent implementation
  // cannot leak into the next test — reset restores the vi.fn factory impl.
  vi.mocked(useQuery).mockReset();
});

describe("ViewerReportShell — read-only toolbar parity", () => {
  it.each([true, false])(
    "discloses the server history window when truncated=%s",
    async (truncated) => {
      const original = vi.mocked(useQuery).getMockImplementation();
      if (!original) throw new Error("no query mock");
      vi.mocked(useQuery).mockImplementation((options) =>
        options.queryKey[0] === "reports.compiledHistory"
          ? makeQueryState({
              data: { entries: [], archiveCount: 101, truncated },
            })
          : original(options),
      );
      render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
      await userEvent.click(screen.getByRole("button", { name: "Periods and more actions" }));
      if (truncated) {
        expect(screen.getByRole("status")).toHaveTextContent("Showing the latest 100 periods.");
      } else {
        expect(screen.queryByText("Showing the latest 100 periods.")).not.toBeInTheDocument();
      }
    },
  );

  it("surfaces a history-query failure instead of silently truncating period navigation", () => {
    const resultsByQuery = new Map<unknown, ReturnType<typeof useQuery>>([
      ["reports.compiledHistory", makeQueryState({ data: undefined, error: new Error("boom") })],
      ["weeklyReport.get", makeQueryState({ data: undefined })],
      ["pdfExport.status", makeQueryState({ data: undefined })],
    ]);
    vi.mocked(useQuery).mockImplementation((options) => {
      const result = resultsByQuery.get(options.queryKey[0]);
      if (result) return result;
      return makeQueryState({ data: undefined });
    });

    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(screen.getByTestId("viewer-history-error")).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: /select reporting period/i }),
    ).not.toBeInTheDocument();
  });

  it("passes the matching history publication to the form header", () => {
    const original = vi.mocked(useQuery).getMockImplementation();
    if (!original) throw new Error("no query mock");
    vi.mocked(useQuery).mockImplementation((options) =>
      options.queryKey[0] === "reports.compiledHistory"
        ? makeQueryState({
            data: {
              entries: [
                {
                  reportId: "another-report",
                  publishedAt: new Date("2026-06-01T09:00:00.000Z"),
                  publishedByName: "Other Head",
                },
                {
                  reportId: REPORT_ID,
                  publishedAt: new Date("2026-06-15T09:00:00.000Z"),
                  publishedByName: "Ivanov Ivan",
                },
              ],
            },
          })
        : original(options),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(screen.getByTestId("weekly-publication")).toHaveTextContent(
      "2026-06-15T09:00:00.000Z|Ivanov Ivan",
    );
  });

  it("names the publisher in the slides header", () => {
    const original = vi.mocked(useQuery).getMockImplementation();
    if (!original) throw new Error("no query mock");
    vi.mocked(useQuery).mockImplementation((options) =>
      options.queryKey[0] === "reports.compiledHistory"
        ? makeQueryState({
            data: {
              organizationTimeZone: "UTC",
              entries: [
                {
                  reportId: REPORT_ID,
                  periodStart: new Date("2026-04-14T00:00:00.000Z"),
                  periodEnd: new Date("2026-04-20T00:00:00.000Z"),
                  archived: false,
                  publishedAt: new Date("2026-04-20T10:00:00.000Z"),
                  publishedByName: "Ivanov Ivan",
                },
              ],
            },
          })
        : original(options),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "Published Apr 20, Ivanov I.",
    );
  });

  it("form mode renders the scope tabs and the slides link", () => {
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    const scopeTabs = screen.getByRole("group", { name: "Record scope" });
    expect(within(scopeTabs).getByRole("button", { name: "By reporter" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /slides/i })).toBeInTheDocument();
    // The viewer navigates periods in place and must not expose an archive exit.
    expect(screen.queryByRole("link", { name: /back to archive/i })).not.toBeInTheDocument();
  });

  it.each(["head", "admin", "viewer"] as const)(
    "renders one published Export-PDF for the %s role in the document-action row",
    (role) => {
      mockCurrentRole.mockReturnValue(role);
      render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
      const exportButtons = screen.getAllByRole("button", {
        name: /export pdf/i,
      });
      expect(exportButtons).toHaveLength(1);
      const documentActions = screen.getByRole("group", {
        name: "Document actions",
      });
      expect(within(documentActions).getByRole("button", { name: /export pdf/i })).toBeEnabled();
    },
  );

  it.each(["lead", null] as const)("hides Export PDF when the caller role is %s", (role) => {
    mockCurrentRole.mockReturnValue(role);
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(screen.queryByRole("button", { name: /export pdf/i })).not.toBeInTheDocument();
  });

  it.each(["head", "admin", "viewer"] as const)(
    "hides Export PDF before publication for the %s role",
    (role) => {
      mockCurrentRole.mockReturnValue(role);
      vi.mocked(useQuery).mockImplementation((options) => {
        if (options.queryKey[0] === "weeklyReport.get") {
          return makeQueryState({
            data: {
              status: "active",
              reportId: REPORT_ID,
              periodStart: "2026-06-08T00:00:00.000Z",
              periodEnd: "2026-06-14T00:00:00.000Z",
              periodStatus: "reopened",
            },
          });
        }
        return makeQueryState({ data: { entries: [] } });
      });

      render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

      expect(screen.queryByRole("button", { name: /export pdf/i })).not.toBeInTheDocument();
      expect(
        screen.queryByText("Publish or re-publish the report to export PDF."),
      ).not.toBeInTheDocument();
    },
  );

  it("renders NO mutation affordance (no Publish / Lock / Reopen)", () => {
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
    expect(screen.queryByRole("button", { name: /publish|lock|reopen/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("head-publish-lock-action-stub")).not.toBeInTheDocument();
  });

  it("shows the history failure in the slides header", () => {
    vi.mocked(useQuery).mockImplementation((options) =>
      options.queryKey[0] === "reports.compiledHistory"
        ? makeQueryState({ data: undefined, error: new Error("boom") })
        : makeQueryState({ data: undefined }),
    );
    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);
    expect(screen.getByTestId("viewer-history-error")).toHaveTextContent(
      "Period history unavailable",
    );
  });

  it("view-mode toggle links target /reports/, never /head/report", () => {
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
    const slidesHref = screen.getByRole("link", { name: /slides/i }).getAttribute("href");
    expect(slidesHref).toContain(`/reports/${REPORT_ID}`);
    expect(slidesHref).toContain("mode=slides");
    expect(slidesHref).not.toContain("/head/report");
  });

  it("threads the URL scope into the toggle links", () => {
    mockSearchParams.mockReturnValue(new URLSearchParams("scope=lead"));
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
    const slidesHref = screen.getByRole("link", { name: /slides/i }).getAttribute("href");
    expect(slidesHref).toContain("scope=lead");
  });

  // One-shot recovery markers must not leak into in-shell navigation links,
  // or a later History selection would be misread as a Status navigation.
  it("strips the source/recovery markers from navigation links", () => {
    mockSearchParams.mockReturnValue(new URLSearchParams("source=status&recovery=0&scope=lead"));
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
    const slidesHref = screen.getByRole("link", { name: /slides/i }).getAttribute("href");
    expect(slidesHref).not.toContain("source=");
    expect(slidesHref).not.toContain("recovery=");
    // a legitimate param is still threaded through
    expect(slidesHref).toContain("scope=lead");
  });

  it("selects the addressed older period instead of the newest history entry", async () => {
    const addressedReportId = "2026-W16";
    mockPathname.mockReturnValue(`/reports/${addressedReportId}`);
    const resultsByQuery = new Map<unknown, ReturnType<typeof useQuery>>([
      [
        "reports.compiledHistory",
        makeQueryState({
          data: {
            entries: [
              {
                reportId: "2026-W17",
                periodStart: "2026-04-21T00:00:00.000Z",
                periodEnd: "2026-04-27T00:00:00.000Z",
                archived: false,
              },
              {
                reportId: addressedReportId,
                periodStart: "2026-04-14T00:00:00.000Z",
                periodEnd: "2026-04-20T00:00:00.000Z",
                archived: false,
              },
            ],
          },
        }),
      ],
      [
        "weeklyReport.get",
        makeQueryState({
          data: {
            status: "active",
            reportId: addressedReportId,
            periodStart: "2026-04-14T00:00:00.000Z",
            periodEnd: "2026-04-20T00:00:00.000Z",
            periodStatus: "published",
          },
        }),
      ],
      ["pdfExport.status", makeQueryState({ data: undefined })],
    ]);
    vi.mocked(useQuery).mockImplementation((options) => {
      const queryId = options.queryKey[0];
      const result = resultsByQuery.get(queryId);
      if (!result) throw new Error(`Unexpected query: ${String(queryId)}`);
      return result;
    });

    render(<ViewerReportShell reportId={addressedReportId} mode="form" />);

    await userEvent.click(screen.getByRole("button", { name: "Periods and more actions" }));
    const periodTrigger = screen.getByRole("combobox", {
      name: /select reporting period/i,
    });
    expect(periodTrigger).toHaveTextContent("Apr 14–20, 2026");
    expect(periodTrigger).not.toHaveTextContent("Apr 21–27, 2026");
  });

  it("slides mode renders the deck with activity disabled (head-only procedure)", () => {
    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);
    const deck = screen.getByTestId("slides-client-stub");
    expect(deck).toBeInTheDocument();
    expect(deck).toHaveAttribute("data-enable-activity", "false");
    expect(deck.closest("[data-layout-key]")).toHaveAttribute("data-layout-key", "report-page");
    expect(screen.getByRole("heading", { name: /June 8–14/ }).closest("header")).toHaveAttribute(
      "data-layout-key",
      "weekly-report-header",
    );
    expect(screen.getByTestId("slides-view-tabs")).toHaveAttribute(
      "data-layout-key",
      "report-context-toolbar",
    );
    // Still no mutation affordance on the slides surface.
    expect(screen.queryByRole("button", { name: /publish|lock|reopen/i })).not.toBeInTheDocument();
  });

  it("reserves the loaded compact chrome while slides data is pending", () => {
    vi.mocked(useQuery).mockImplementation(() =>
      makeQueryState({ data: undefined, isLoading: true }),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.getByTestId("report-page-status-skeleton")).toBeInTheDocument();
    expect(screen.getByTestId("viewer-document-action-skeleton")).toBeInTheDocument();
    expect(screen.getByTestId("viewer-period-navigation-skeleton")).toBeInTheDocument();
  });

  // The export control is gated by the session role, so the action slot is
  // still unknown after the report data resolves until auth.me does.
  it("reserves the document action while the session is pending after the report resolves", () => {
    mockCurrentRole.mockReturnValue(null);
    mockSessionLoading.mockReturnValue(true);

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    // Authority is derived from the report and must render without the session.
    expect(screen.getByTestId("report-page-status")).toHaveTextContent("Published");
    expect(screen.queryByTestId("report-page-status-skeleton")).not.toBeInTheDocument();
    expect(screen.getByTestId("viewer-document-action-skeleton")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export PDF" })).not.toBeInTheDocument();
  });

  it("swaps the session-pending document action for the resolved export control", () => {
    mockCurrentRole.mockReturnValue(null);
    mockSessionLoading.mockReturnValue(true);
    const { rerender } = render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);
    expect(screen.getByTestId("viewer-document-action-skeleton")).toBeInTheDocument();

    mockCurrentRole.mockReturnValue("viewer");
    mockSessionLoading.mockReturnValue(false);
    rerender(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.getByRole("button", { name: "Export PDF" })).toBeEnabled();
    expect(screen.queryByTestId("viewer-document-action-skeleton")).not.toBeInTheDocument();
  });
});
