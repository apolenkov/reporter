// @vitest-environment jsdom
// Read-only shell pins toolbar authority and one-shot NOT_FOUND recovery;
// other failures remain terminal.

import "@testing-library/jest-dom/vitest";

import { useQuery } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeQueryState } from "../../../test-utils/query-state";

const { mockCurrentRole, mockSessionLoading } = vi.hoisted(() => ({
  mockCurrentRole: vi.fn<() => "admin" | "head" | "lead" | "viewer" | null>(() => "viewer"),
  mockSessionLoading: vi.fn<() => boolean>(() => false),
}));

vi.mock("../../../shared/lib/auth/session-provider", async () => ({
  SessionContext: (await import("react")).createContext(null),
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
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
    title?: string;
  }) => (
    <a href={href} className={className} title={title}>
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
  it("does not reserve a document action for a resolved unauthenticated session", () => {
    mockCurrentRole.mockReturnValue(null);
    mockSessionLoading.mockReturnValue(false);

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.queryByTestId("viewer-document-action-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export PDF" })).not.toBeInTheDocument();
  });

  it("does not reserve a document action for a no-period response with a pending session", () => {
    mockCurrentRole.mockReturnValue(null);
    mockSessionLoading.mockReturnValue(true);
    vi.mocked(useQuery).mockImplementation((options) =>
      options.queryKey[0] === "weeklyReport.get"
        ? makeQueryState({ data: { status: "no-period", report: null } })
        : makeQueryState({ data: { entries: [] } }),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.queryByTestId("viewer-document-action-skeleton")).not.toBeInTheDocument();
  });

  it("keeps loaded authority and document actions while history loads", () => {
    const resultsByQuery = new Map<unknown, ReturnType<typeof useQuery>>([
      ["reports.compiledHistory", makeQueryState({ data: undefined, isLoading: true })],
      [
        "weeklyReport.get",
        makeQueryState({
          data: {
            status: "active",
            reportId: REPORT_ID,
            periodStart: new Date("2026-06-08T00:00:00.000Z"),
            periodEnd: "2026-06-14T00:00:00.000Z",
            periodStatus: "published",
          },
        }),
      ],
      ["pdfExport.status", makeQueryState({ data: undefined })],
    ]);
    vi.mocked(useQuery).mockImplementation(
      (options) => resultsByQuery.get(options.queryKey[0]) ?? makeQueryState({ data: undefined }),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.getByTestId("report-page-status")).toHaveTextContent("Published");
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeEnabled();
    expect(screen.getByTestId("viewer-period-navigation-skeleton")).toBeVisible();
    expect(screen.queryByTestId("report-page-status-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("viewer-document-action-skeleton")).not.toBeInTheDocument();
  });

  it("does not show document placeholders for a terminal display error", () => {
    const resultsByQuery = new Map<unknown, ReturnType<typeof useQuery>>([
      ["reports.compiledHistory", makeQueryState({ data: undefined, isLoading: true })],
      ["weeklyReport.get", makeQueryState({ data: undefined, error: new Error("display failed") })],
      ["pdfExport.status", makeQueryState({ data: undefined })],
    ]);
    vi.mocked(useQuery).mockImplementation(
      (options) => resultsByQuery.get(options.queryKey[0]) ?? makeQueryState({ data: undefined }),
    );

    render(<ViewerReportShell reportId={REPORT_ID} mode="slides" />);

    expect(screen.getByTestId("viewer-period-navigation-skeleton")).toBeVisible();
    expect(screen.queryByTestId("report-page-status-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("viewer-document-action-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export PDF" })).not.toBeInTheDocument();
  });
});

// Recovery is limited to the report route because a rejected stale link
// surfaces there as an invalid-link NOT_FOUND.
describe("ViewerReportShell — one-shot race recovery", () => {
  function makeGetErrorImpl() {
    return (opts: { queryKey?: readonly unknown[] }) => {
      if (opts.queryKey?.[0] === "weeklyReport.get") {
        // Shape getClientErrorDetails reads as a NOT_FOUND → isInvalidLink.
        return makeQueryState({
          data: undefined,
          error: { data: { code: "NOT_FOUND" } },
        });
      }
      return makeQueryState({ data: { entries: [] } });
    };
  }

  afterEach(() => {
    mockSearchParams.mockReturnValue(new URLSearchParams());
    mockReplace.mockReset();
    vi.mocked(useQuery).mockReset();
  });

  it("redirects once to /reports/latest?recovery=1 from the Status entry (source=status, recovery=0)", () => {
    mockSearchParams.mockReturnValue(new URLSearchParams("source=status&recovery=0"));
    vi.mocked(useQuery).mockImplementation(makeGetErrorImpl());

    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(mockReplace).toHaveBeenCalledWith("/reports/latest?recovery=1");
    // The terminal "Report not found" notice must not flash; show resolving.
    expect(screen.getByRole("status")).toHaveTextContent(/opening the summary report/i);
  });

  it("does NOT redirect when already retried (recovery=1) — loop guard", () => {
    mockSearchParams.mockReturnValue(new URLSearchParams("source=status&recovery=1"));
    vi.mocked(useQuery).mockImplementation(makeGetErrorImpl());

    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each([
    { query: "source=status&source=history&recovery=0", recover: false },
    { query: "source=status&recovery=1&recovery=0", recover: true },
  ])("treats repeated status-entry markers as absent: $query", ({ query, recover }) => {
    mockSearchParams.mockReturnValue(new URLSearchParams(query));
    vi.mocked(useQuery).mockImplementation(makeGetErrorImpl());
    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);
    if (recover) expect(mockReplace).toHaveBeenCalledWith("/reports/latest?recovery=1");
    else expect(mockReplace).not.toHaveBeenCalled();
  });

  it("does NOT redirect on a direct/History NOT_FOUND (no source=status)", () => {
    mockSearchParams.mockReturnValue(new URLSearchParams());
    vi.mocked(useQuery).mockImplementation(makeGetErrorImpl());

    render(<ViewerReportShell reportId={REPORT_ID} mode="form" />);

    expect(mockReplace).not.toHaveBeenCalled();
  });
});
