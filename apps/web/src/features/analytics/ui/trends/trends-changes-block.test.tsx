import { fireEvent, render, screen } from "@testing-library/react";
import type { TrafficLightHistoryOutput } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { TrafficLightHistoryTable } from "../traffic-light-history.table";
import { TrendsChangesBlock } from "./trends-changes-block";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";
const periods = [
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", reportId: REPORT_A, omissions: OMISSIONS },
  { periodStart: "2026-08-24", periodEnd: "2026-08-30", reportId: REPORT_B, omissions: OMISSIONS },
] as const;

function UnifiedHistory({
  history,
}: {
  readonly history: Pick<TrafficLightHistoryOutput, "periods" | "rows" | "newRisksWithoutProduct">;
}) {
  return (
    <>
      <TrendsChangesBlock history={history} />
      <TrafficLightHistoryTable
        {...history}
        headingId="history"
        openRisks={history.periods.map(() => 0)}
      />
    </>
  );
}

describe("Unified status history", () => {
  it("shows changes and risks in history instead of duplicate lists", () => {
    render(
      <UnifiedHistory
        history={{
          periods,
          newRisksWithoutProduct: [null, 2],
          rows: [
            {
              projectId: "alpha",
              projectName: "Alpha",
              statuses: ["red", "yellow"],
              riskCounts: [1, 3],
              newRiskCounts: [null, 2],
            },
            {
              projectId: "beta",
              projectName: "Beta",
              statuses: ["green", "yellow"],
              riskCounts: [0, 0],
              newRiskCounts: [null, 0],
            },
            {
              projectId: "gamma",
              projectName: "Gamma",
              statuses: ["yellow", "yellow"],
              riskCounts: [2, 1],
              newRiskCounts: [null, 0],
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "What changed since the previous report" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Improved" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Worsened" })).toBeNull();
    const improved = screen.getByRole("rowheader", { name: "Alpha" }).closest("tr");
    const worsened = screen.getByRole("rowheader", { name: "Beta" }).closest("tr");
    expect(improved).toHaveTextContent("Recovered");
    expect(improved).toHaveTextContent("Blocked");
    expect(improved).toHaveTextContent("At risk");
    expect(improved).toHaveTextContent("2 new risks");
    expect(worsened).toHaveTextContent("Slipped");
    expect(screen.getByText("No product: 2 new risks")).toBeVisible();
    expect(screen.getByText("Previous report: Aug 17–23, 2026")).toBeVisible();
    expect(screen.queryByRole("rowheader", { name: "Gamma" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Unchanged: 1 product" }));
    expect(screen.getByRole("rowheader", { name: "Gamma" })).toBeVisible();
  });

  it("moves a product name to the next line whole instead of hyphenating it", () => {
    render(
      <UnifiedHistory
        history={{
          periods,
          newRisksWithoutProduct: [null, 0],
          rows: [
            {
              projectId: "alpha",
              projectName: "Платёжный шлюз",
              statuses: ["green", "yellow"],
              riskCounts: [0, 0],
              newRiskCounts: [null, 0],
            },
            {
              projectId: "beta",
              projectName: "Шлюз безопасности",
              statuses: ["yellow", "red"],
              riskCounts: [0, 0],
              newRiskCounts: [null, 0],
            },
          ],
        }}
      />,
    );

    const line = screen.getByRole("rowheader", { name: "Платёжный шлюз" });
    expect(line.closest(".break-words")).not.toBeNull();
    expect(line.closest(".hyphens-auto")).toBeNull();
  });

  it("folds unchanged rows when nothing changed", () => {
    render(
      <UnifiedHistory
        history={{
          periods,
          newRisksWithoutProduct: [null, 0],
          rows: [
            {
              projectId: "alpha",
              projectName: "Alpha",
              statuses: ["green", "green"],
              riskCounts: [1, 1],
              newRiskCounts: [null, 0],
            },
          ],
        }}
      />,
    );

    const fold = screen.getByRole("button", { name: "Unchanged: 1 product" });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("rowheader", { name: "Alpha" })).toBeNull();
    fireEvent.click(fold);
    expect(screen.getByRole("rowheader", { name: "Alpha" })).toBeVisible();
    expect(screen.queryAllByRole("list")).toHaveLength(0);
  });

  it("explains that two periods are needed when there is only one", () => {
    render(
      <UnifiedHistory
        history={{
          periods: [periods[0]],
          newRisksWithoutProduct: [null],
          rows: [
            {
              projectId: "alpha",
              projectName: "Alpha",
              statuses: ["green"],
              riskCounts: [0],
              newRiskCounts: [null],
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByText("Nothing to compare yet: two published weeks are needed."),
    ).toBeVisible();
  });
});
