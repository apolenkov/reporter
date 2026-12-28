// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import type { QueryObserverResult } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { PeriodComparisonInput } from "@weeklyreport/shared";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as LeadSubmissionsTableModule from "../../../../features/analytics/ui/lead-submissions.table";
import type * as TrafficLightTableModule from "../../../../features/analytics/ui/traffic-light-history.table";
import { expectDefined } from "../../../../test-utils/expect-defined";
import { makeQueryState } from "../../../../test-utils/query-state";

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports/trends",
  useRouter: () => ({ replace: navigation.replace, push: vi.fn() }),
  useSearchParams: () => navigation.searchParams,
}));

const trpcInputs = vi.hoisted(() => ({
  trafficLightHistory: vi.fn<(input: unknown) => void>(),
  leadVelocity: vi.fn<(input: unknown) => void>(),
  periodComparison: vi.fn<(input: PeriodComparisonInput) => void>(),
}));

vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    analytics: {
      trafficLightHistory: {
        queryOptions: (input: unknown) => {
          trpcInputs.trafficLightHistory(input);
          return { queryKey: ["analytics.trafficLightHistory", input] };
        },
      },
      leadVelocity: {
        queryOptions: (input: unknown) => {
          trpcInputs.leadVelocity(input);
          return { queryKey: ["analytics.leadVelocity", input] };
        },
      },
      periodComparison: {
        queryOptions: (input: PeriodComparisonInput) => {
          trpcInputs.periodComparison(input);
          return { queryKey: ["analytics.periodComparison", input] };
        },
      },
    },
  }),
}));

vi.mock("@tanstack/react-query", () => ({ useQuery: vi.fn() }));

vi.mock("../../../../shared/hooks/query/use-query-error-handler", () => ({
  useQueryErrorHandler: vi.fn(),
}));

// Both tables stay real, so the test sees the columns the page asks them for.
vi.mock("../../../../features/analytics/ui/traffic-light-history.table", async (importOriginal) => {
  const { TrafficLightHistoryTable: Table } =
    await importOriginal<typeof TrafficLightTableModule>();
  return {
    TrafficLightHistoryTable: (props: ComponentProps<typeof Table>) => (
      <div data-testid="traffic-light-history-table">
        <Table {...props} />
      </div>
    ),
  };
});
vi.mock("../../../../features/analytics/ui/lead-submissions.table", async (importOriginal) => {
  const { LeadSubmissionsTable: Table } = await importOriginal<typeof LeadSubmissionsTableModule>();
  return {
    LeadSubmissionsTable: (props: ComponentProps<typeof Table>) => (
      <div data-testid="lead-submissions-table">
        <Table {...props} />
      </div>
    ),
  };
});
vi.mock("../../../../features/analytics/ui/period-comparison.table", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../features/analytics/ui/period-comparison.table")
  >()),
  PeriodComparisonTable: () => <div data-testid="period-comparison-table" />,
}));

import { TrendsPageClient as TrendsPage } from "./trends-page-client";

const REPORT_OLD = "10000000-0000-4000-8000-000000000001";
const REPORT_NEW = "10000000-0000-4000-8000-000000000002";
const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false };
const PERIOD_OLD = {
  periodStart: "2026-08-31",
  periodEnd: "2026-09-06",
  reportId: REPORT_OLD,
  omissions: NOTHING_OMITTED,
};
const PERIOD_NEW = {
  periodStart: "2026-09-07",
  periodEnd: "2026-09-13",
  reportId: REPORT_NEW,
  omissions: NOTHING_OMITTED,
};

const HISTORY = {
  periods: [PERIOD_OLD, PERIOD_NEW],
  rows: [
    {
      projectId: "11111111-1111-4111-8111-111111111111",
      projectName: "Alpha",
      statuses: ["green", "yellow"],
      riskCounts: [0, 1],
      newRiskCounts: [0, 1],
    },
  ],
  openRisks: [0, 1],
  newRisksWithoutProduct: [0, 1],
} as const;

const VELOCITY = [
  {
    ...PERIOD_NEW,
    leads: [
      {
        leadId: "22222222-2222-4222-8222-222222222222",
        leadName: "Ivanova",
        submittedSections: 1,
      },
    ],
  },
] as const;

const COMPARISON = {
  periodA: PERIOD_OLD,
  periodB: PERIOD_NEW,
  rows: [
    {
      projectId: "11111111-1111-4111-8111-111111111111",
      projectName: "Alpha",
      statusA: "green",
      statusB: "yellow",
      riskCountA: 0,
      riskCountB: 1,
      riskDelta: 1,
    },
  ],
} as const;

type QueryKey = readonly [string, unknown];

const MS_PER_DAY = 86_400_000;

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / MS_PER_DAY,
  );
}

const historyState = vi.fn<() => QueryObserverResult>();
const velocityState = vi.fn<() => QueryObserverResult>();
const comparisonState = vi.fn<() => QueryObserverResult>();

function mockQueries() {
  vi.mocked(useQuery).mockImplementation((options: unknown) => {
    const [name] = (options as { queryKey: QueryKey }).queryKey;
    if (name === "analytics.trafficLightHistory") return historyState();
    if (name === "analytics.leadVelocity") return velocityState();
    if (name === "analytics.periodComparison") return comparisonState();
    throw new Error(`Unexpected query ${name}`);
  });
}

function comparisonQueryOptions() {
  const call = vi
    .mocked(useQuery)
    .mock.calls.map(([options]) => options)
    .find(
      (options) => (options as { queryKey: QueryKey }).queryKey[0] === "analytics.periodComparison",
    );
  return call as { queryKey: QueryKey; enabled?: boolean } | undefined;
}

describe("TrendsPage — three-section analytics shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigation.searchParams = new URLSearchParams();
    historyState.mockReturnValue(makeQueryState({ data: HISTORY }));
    velocityState.mockReturnValue(makeQueryState({ data: VELOCITY }));
    comparisonState.mockReturnValue(makeQueryState({ data: COMPARISON }));
    mockQueries();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("puts the weeks missed since the last publication first in both tables", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T12:00:00.000Z"));

    render(<TrendsPage />);

    for (const testId of ["traffic-light-history-table", "lead-submissions-table"]) {
      const headers = within(screen.getByTestId(testId)).getAllByRole("columnheader");
      expect(headers[1]).toHaveAccessibleName("No reports");
    }
  });

  it("renders all three tables and compares the latest two periods", () => {
    render(<TrendsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Trends" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByTestId("traffic-light-history-table")).toBeInTheDocument();
    expect(screen.getByTestId("lead-submissions-table")).toBeInTheDocument();
    expect(screen.getByTestId("period-comparison-table")).toBeInTheDocument();
    expect(trpcInputs.periodComparison).toHaveBeenCalledWith({
      periodA: PERIOD_OLD.periodEnd,
      periodB: PERIOD_NEW.periodEnd,
    });
    expect(comparisonQueryOptions()).toMatchObject({ enabled: true });
    expect(
      screen.getByRole("heading", { name: "What changed since the previous report" }),
    ).toBeVisible();
    const input = expectDefined(trpcInputs.trafficLightHistory.mock.lastCall?.[0]) as {
      periodFrom: string;
      periodTo: string;
    };
    expect(input.periodFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(input.periodTo).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });

  it.each([
    ["periodTo=2026-07-26", "2026-05-03", "2026-07-26"],
    ["periodTo=2026-02-29", "2026-04-24", "2026-07-17"],
    ["periodTo=2026-07-26&periodTo=2026-07-26", "2026-04-24", "2026-07-17"],
  ])("applies a single calendar end to both queries for %s", (search, periodFrom, periodTo) => {
    vi.setSystemTime(new Date("2026-07-17T12:00:00.000Z"));
    navigation.searchParams = new URLSearchParams(search);
    render(<TrendsPage />);
    const bounds = { periodFrom, periodTo };
    expect(trpcInputs.trafficLightHistory).toHaveBeenCalledWith(bounds);
    expect(trpcInputs.leadVelocity).toHaveBeenCalledWith(bounds);
  });

  it("includes a Sunday-ending report already published on Friday in both queries", () => {
    vi.setSystemTime(new Date("2026-07-17T12:00:00.000Z"));
    navigation.searchParams = new URLSearchParams("periodTo=2026-07-19");
    render(<TrendsPage />);
    const bounds = { periodFrom: "2026-04-26", periodTo: "2026-07-19" };
    expect(trpcInputs.trafficLightHistory).toHaveBeenCalledWith(bounds);
    expect(trpcInputs.leadVelocity).toHaveBeenCalledWith(bounds);
  });

  it("uses the dashboard week for both trends queries", () => {
    navigation.searchParams = new URLSearchParams("periodTo=2026-07-19");
    render(<TrendsPage />);
    const queryWindow = { periodFrom: "2026-04-26", periodTo: "2026-07-19" };
    expect(trpcInputs.trafficLightHistory).toHaveBeenCalledWith(queryWindow);
    expect(trpcInputs.leadVelocity).toHaveBeenCalledWith(queryWindow);
    expect(screen.getByText(/Published reports through/u)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(navigation.replace).toHaveBeenCalledWith(
      "/reports/trends?periodTo=2026-07-19&range=year",
      { scroll: false },
    );
  });

  it("defaults to a 12-week window and switches to a year kept in the address", () => {
    const { unmount } = render(<TrendsPage />);
    const defaultInput = trpcInputs.trafficLightHistory.mock.lastCall?.[0] as {
      periodFrom: string;
      periodTo: string;
    };
    expect(daysBetween(defaultInput.periodFrom, defaultInput.periodTo)).toBe(84);
    expect(screen.getByRole("button", { name: "12 weeks" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(navigation.replace).toHaveBeenCalledWith("/reports/trends?range=year", {
      scroll: false,
    });
    unmount();

    navigation.searchParams = new URLSearchParams("range=year");
    render(<TrendsPage />);
    const yearInput = trpcInputs.trafficLightHistory.mock.lastCall?.[0] as {
      periodFrom: string;
      periodTo: string;
    };
    expect(daysBetween(yearInput.periodFrom, yearInput.periodTo)).toBeGreaterThan(300);
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "12 weeks" }));
    expect(navigation.replace).toHaveBeenLastCalledWith("/reports/trends", { scroll: false });
  });

  it("reserves the actual comparison text while its query is pending", () => {
    comparisonState.mockReturnValue(makeQueryState({ data: undefined, isLoading: true }));
    render(<TrendsPage />);
    const loading = screen.getByRole("status", { name: "Loading data" });
    const summary = within(loading).getByText(
      /Latest period Sep 7–13, 2026 compared with previous period/u,
    );
    expect(summary).toHaveClass("mb-3", "text-sm");
    expect(summary.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(summary).not.toBeVisible();
  });

  it("shows a skeleton per section while the queries load", () => {
    historyState.mockReturnValue(makeQueryState({ data: undefined, isLoading: true }));
    velocityState.mockReturnValue(makeQueryState({ data: undefined, isLoading: true }));
    comparisonState.mockReturnValue(makeQueryState({ data: undefined, isLoading: true }));

    render(<TrendsPage />);

    expect(screen.getAllByRole("status", { name: "Loading data" })).toHaveLength(3);
    expect(screen.queryByRole("status", { name: "Loading changes" })).toBeNull();
    const [history, submissions, comparison] = screen.getAllByRole("status", {
      name: "Loading data",
    });
    expect(history?.querySelector(".mb-3")?.firstElementChild).toHaveClass("min-h-[5.75rem]");
    expect(submissions?.querySelector(".mb-3")).toBeNull();
    expect(comparison?.querySelector(".mb-3")).toHaveClass("text-sm");
    expect(comparison?.querySelector(".mb-3")?.querySelectorAll("span")).toHaveLength(0);
  });

  it("keeps every loaded table when a refresh fails and repeats only the failed loads", () => {
    const refetchHistory = vi.fn(() => Promise.resolve());
    const refetchVelocity = vi.fn(() => Promise.resolve());
    const refetchComparison = vi.fn(() => Promise.resolve());
    const failure = new Error("refresh failed");
    const older = Date.parse("2026-09-14T09:05:00");
    historyState.mockReturnValue(
      makeQueryState({
        data: HISTORY,
        error: failure,
        dataUpdatedAt: Date.parse("2026-09-14T10:30:00"),
        refetch: refetchHistory,
      }),
    );
    velocityState.mockReturnValue(
      makeQueryState({
        data: VELOCITY,
        error: failure,
        dataUpdatedAt: older,
        refetch: refetchVelocity,
      }),
    );
    comparisonState.mockReturnValue(
      makeQueryState({ data: COMPARISON, refetch: refetchComparison }),
    );

    render(<TrendsPage />);

    expect(screen.getByTestId("traffic-light-history-table")).toBeInTheDocument();
    expect(screen.getByTestId("lead-submissions-table")).toBeInTheDocument();
    expect(screen.getByTestId("period-comparison-table")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const notice = screen.getByTestId("stale-data-notice");
    expect(notice).toHaveTextContent(/0?9:05/u);

    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    expect(refetchHistory).toHaveBeenCalledTimes(1);
    expect(refetchVelocity).toHaveBeenCalledTimes(1);
    expect(refetchComparison).not.toHaveBeenCalled();
  });

  it("replaces only the table that never loaded", () => {
    velocityState.mockReturnValue(
      makeQueryState({ data: undefined, error: new Error("first load failed") }),
    );

    render(<TrendsPage />);

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByTestId("lead-submissions-table")).not.toBeInTheDocument();
    expect(screen.getByTestId("traffic-light-history-table")).toBeInTheDocument();
    expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();
  });

  it("disables the comparison query and explains it under two periods", () => {
    historyState.mockReturnValue(
      makeQueryState({
        data: { periods: [PERIOD_NEW], rows: [] },
      }),
    );

    render(<TrendsPage />);

    expect(
      screen.getByText("At least two published periods are required for comparison."),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("period-comparison-table")).not.toBeInTheDocument();
    expect(comparisonQueryOptions()).toMatchObject({ enabled: false });
    const fallback = trpcInputs.periodComparison.mock.lastCall?.[0];
    expect(fallback?.periodA).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(fallback?.periodB).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });

  it("keeps other sections usable when one query fails", () => {
    velocityState.mockReturnValue(
      makeQueryState({
        data: undefined,
        error: new Error("velocity down"),
      }),
    );

    render(<TrendsPage />);

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByTestId("traffic-light-history-table")).toBeInTheDocument();
    expect(screen.getByTestId("period-comparison-table")).toBeInTheDocument();
  });

  it("retries both failed comparison dependencies with cached history", () => {
    const historyRefetch = vi.fn().mockResolvedValue(undefined);
    const comparisonRefetch = vi.fn().mockResolvedValue(undefined);
    historyState.mockReturnValue(
      makeQueryState({
        data: HISTORY,
        error: new Error("history down"),
        refetch: historyRefetch,
      }),
    );
    comparisonState.mockReturnValue(
      makeQueryState({
        data: COMPARISON,
        error: new Error("comparison down"),
        refetch: comparisonRefetch,
      }),
    );
    render(<TrendsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(historyRefetch).toHaveBeenCalledOnce();
    expect(comparisonRefetch).toHaveBeenCalledOnce();
  });

  it("retries the history query when the history error breaks the comparison", () => {
    const historyRefetch = vi.fn().mockResolvedValue(undefined);
    historyState.mockReturnValue(
      makeQueryState({
        data: undefined,
        error: new Error("history down"),
        refetch: historyRefetch,
      }),
    );

    render(<TrendsPage />);

    // History and comparison sections both surface the same failing query.
    const retries = screen.getAllByRole("button", { name: "Retry" });
    expect(retries).toHaveLength(2);
    fireEvent.click(expectDefined(retries[1]));
    expect(historyRefetch).toHaveBeenCalledTimes(1);
  });
});
