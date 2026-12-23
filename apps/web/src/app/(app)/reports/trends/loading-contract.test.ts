import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { TrendsPageClient as TrendsPage } from "./trends-page-client";

const comparisonQueryOptions = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports/trends",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    analytics: {
      trafficLightHistory: {
        queryOptions: () => ({
          queryKey: ["history"],
          queryFn: () => new Promise(() => undefined),
        }),
      },
      leadVelocity: {
        queryOptions: () => ({
          queryKey: ["velocity"],
          queryFn: () => new Promise(() => undefined),
        }),
      },
      periodComparison: {
        queryOptions: (input: unknown) => {
          comparisonQueryOptions(input);
          return {
            queryKey: ["comparison"],
            queryFn: () => new Promise(() => undefined),
          };
        },
      },
    },
  }),
}));

function renderPage(client: QueryClient) {
  render(createElement(QueryClientProvider, { client }, createElement(TrendsPage)));
}

const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";

describe("Trends query loading", () => {
  it("renders local skeletons for pending queries", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderPage(client);
    expect(screen.getAllByRole("status", { name: "Loading data" })).toHaveLength(3);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Reporter submissions" })).toBeVisible();
    client.clear();
  });

  it("renders ready tables directly while a sibling query stays pending", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(["history"], {
      periods: [
        {
          periodStart: "2026-08-17",
          periodEnd: "2026-08-23",
          reportId: REPORT_A,
          omissions: NOTHING_OMITTED,
        },
        {
          periodStart: "2026-08-24",
          periodEnd: "2026-08-30",
          reportId: REPORT_B,
          omissions: NOTHING_OMITTED,
        },
      ],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["green", "red"],
          riskCounts: [0, 1],
          newRiskCounts: [0, 1],
        },
      ],
      openRisks: [0, 1],
      newRisksWithoutProduct: [0, 1],
    });
    client.setQueryData(["comparison"], {
      periodA: {
        periodStart: "2026-08-01",
        periodEnd: "2026-08-23",
        reportId: REPORT_A,
        omissions: NOTHING_OMITTED,
      },
      periodB: {
        periodStart: "2026-08-20",
        periodEnd: "2026-08-30",
        reportId: REPORT_B,
        omissions: NOTHING_OMITTED,
      },
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statusA: "green",
          statusB: "red",
          riskCountA: 0,
          riskCountB: 1,
          riskDelta: 1,
        },
      ],
    });
    renderPage(client);
    expect(comparisonQueryOptions).toHaveBeenLastCalledWith({
      periodA: "2026-08-23",
      periodB: "2026-08-30",
    });
    expect(
      screen.getByText(
        "Latest period Aug 20–30, 2026 compared with previous period Aug 1–23, 2026. Risk change is latest minus previous.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("table", { name: "Status history data" })).toBeVisible();
    const historySection = screen
      .getByRole("heading", { name: "Status history" })
      .closest("section");
    expect(
      within(expectDefined(historySection)).getByRole("region", {
        name: "Status history",
      }),
    ).toHaveAttribute("tabindex", "0");
    expect(
      screen.getByRole("table", {
        name: "Period comparison data",
      }),
    ).toBeVisible();
    expect(screen.getAllByRole("status", { name: "Loading data" })).toHaveLength(1);
    client.clear();
  });

  it("shows ready Lead submissions from the leadVelocity query while history stays pending", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(
      ["velocity"],
      [
        {
          periodStart: "2026-08-24",
          periodEnd: "2026-08-30",
          reportId: REPORT_A,
          omissions: NOTHING_OMITTED,
          leads: [
            { leadId: "lead-a", leadName: "Alex", submittedSections: 3 },
            { leadId: "lead-b", leadName: "Blair", submittedSections: 0 },
          ],
        },
      ],
    );
    renderPage(client);
    const table = screen.getByRole("table", { name: "Reporter submissions" });
    expect(within(table).getByRole("cell", { name: "Submitted" })).toBeVisible();
    expect(within(table).getByRole("cell", { name: "Not submitted" })).toBeVisible();
    const submissionsSection = expectDefined(table.closest("section"));
    expect(
      within(submissionsSection).getByRole("region", {
        name: "Reporter submissions",
      }),
    ).toHaveAttribute("aria-labelledby", "trends-submissions-heading");
    expect(screen.getAllByRole("status", { name: "Loading data" })).toHaveLength(2);
    client.clear();
  });
});
