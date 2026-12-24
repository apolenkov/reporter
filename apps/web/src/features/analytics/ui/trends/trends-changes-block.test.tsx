import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TrendsChangesBlock } from "./trends-changes-block";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";
const periods = [
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", reportId: REPORT_A, omissions: OMISSIONS },
  { periodStart: "2026-08-24", periodEnd: "2026-08-30", reportId: REPORT_B, omissions: OMISSIONS },
] as const;

describe("TrendsChangesBlock", () => {
  it("lists improved, worsened and new risks with product names and status words", () => {
    render(
      <TrendsChangesBlock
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
    expect(screen.getByRole("heading", { name: "Improved" })).toBeVisible();
    expect(screen.getByText("Alpha: Blocked → At risk")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Worsened" })).toBeVisible();
    expect(screen.getByText("Beta: On track → At risk")).toBeVisible();
    expect(screen.getByRole("heading", { name: "New risks" })).toBeVisible();
    expect(screen.getByText("Alpha: 2 new risks")).toBeVisible();
    expect(screen.getByText("No product: 2 new risks")).toBeVisible();
    expect(screen.getByText("Aug 17–23, 2026 → Aug 24–30, 2026")).toBeVisible();
    expect(screen.queryByText(/Gamma/)).not.toBeInTheDocument();
    expect(
      screen.queryByText("Statuses are the same and there are no new risks."),
    ).not.toBeInTheDocument();
  });

  it("hyphenates product names instead of breaking them by letters", () => {
    render(
      <TrendsChangesBlock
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

    const line = screen.getByText("Платёжный шлюз: On track → At risk");
    expect(line.closest(".break-words")).toHaveClass("break-words", "hyphens-auto");
    expect(line.closest("section")).toHaveClass("hyphens-auto");
  });

  it("shows one calm line when nothing changed", () => {
    render(
      <TrendsChangesBlock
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

    expect(screen.getByText("Statuses are the same and there are no new risks.")).toBeVisible();
    expect(screen.queryAllByRole("list")).toHaveLength(0);
  });

  it("explains that two periods are needed when there is only one", () => {
    render(
      <TrendsChangesBlock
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
