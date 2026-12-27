import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { MIN_STATUS_COL_REM } from "../analytics-table";
import { LeadSubmissionsTable } from "../lead-submissions.table";
import { TrafficLightHistoryTable } from "../traffic-light-history.table";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";
const REPORT_C = "10000000-0000-4000-8000-000000000003";
const period = (periodStart: string, periodEnd: string, reportId: string) => ({
  periodStart,
  periodEnd,
  reportId,
  omissions: OMISSIONS,
});

describe("Trends gap columns and weekly risks", () => {
  it("marks missing weeks with a hatched No reports column and shows open risks", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={[
          period("2026-08-17", "2026-08-23", REPORT_A),
          period("2026-08-24", "2026-08-30", REPORT_B),
          period("2026-09-21", "2026-09-27", REPORT_C),
        ]}
        rows={[
          {
            projectId: "alpha",
            projectName: "Alpha",
            statuses: ["green", "yellow", "red"],
            riskCounts: [1, 2, 3],
            newRiskCounts: [1, 2, 3],
          },
        ]}
        openRisks={[1, 2, 3]}
      />,
    );

    const table = screen.getByRole("table", { name: "Status history data" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Product",
      "Sep 21–27, 2026 Latest",
      "No reports",
      "Aug 24–30, 2026",
      "Aug 17–23, 2026",
    ]);
    const gapHeader = within(table).getByRole("columnheader", { name: "No reports" });
    expect(gapHeader).toHaveClass("analytics-gap-column");

    const projectRow = expectDefined(
      screen.getByRole("rowheader", { name: "Alpha" }).closest("tr"),
    );
    const projectCells = within(projectRow).getAllByRole("cell");
    expect(projectCells.map((cell) => cell.textContent.trim())).toEqual([
      "Blocked ↓ Slipped 3 new risks",
      "No reports",
      "At risk",
      "On track",
    ]);
    expect(projectCells[1]).toHaveClass("analytics-gap-column");
    expect(within(projectCells[1] ?? document.body).getByText("No reports")).toHaveClass("sr-only");
    expect(within(projectCells[1] ?? document.body).getByText("No reports")).not.toHaveClass(
      "max-sm:sr-only",
    );

    const risksRow = expectDefined(
      screen.getByRole("rowheader", { name: "Open risks" }).closest("tr"),
    );
    const riskCells = within(risksRow).getAllByRole("cell");
    expect(riskCells.map((cell) => cell.textContent.trim())).toEqual(["3", "No reports", "2", "1"]);
    expect(riskCells[0]).toHaveClass("font-semibold");
    expect(riskCells[0]).not.toHaveClass("text-right");
    expect(riskCells[1]).toHaveClass("analytics-gap-column");
  });

  it("links period dates and statuses to their report", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={[
          period("2026-08-17", "2026-08-23", REPORT_A),
          period("2026-08-24", "2026-08-30", REPORT_B),
        ]}
        rows={[
          {
            projectId: "alpha",
            projectName: "Alpha",
            statuses: ["green", "yellow"],
            riskCounts: [0, 0],
            newRiskCounts: [0, 0],
          },
        ]}
        openRisks={[0, 0]}
      />,
    );

    expect(screen.getByRole("link", { name: "Aug 24–30, 2026" })).toHaveAttribute(
      "href",
      `/reports/${REPORT_B}`,
    );
    const statusLink = screen.getByRole("link", {
      name: "At risk: Alpha, Aug 24–30, 2026, Open",
    });
    expect(statusLink).toHaveAttribute("href", `/reports/${REPORT_B}`);
  });

  it("uses different words for a gap and an unsubmitted report", () => {
    render(
      <LeadSubmissionsTable
        headingId="submissions-heading"
        rows={[
          {
            ...period("2026-08-17", "2026-08-23", REPORT_A),
            leads: [{ leadId: "lead-a", leadName: "Alex", submittedSections: 0 }],
          },
          {
            ...period("2026-09-21", "2026-09-27", REPORT_C),
            leads: [{ leadId: "lead-a", leadName: "Alex", submittedSections: 0 }],
          },
        ]}
      />,
    );

    const table = screen.getByRole("table", { name: "Reporter submissions" });
    expect(within(table).getByRole("columnheader", { name: "No reports" })).toHaveClass(
      "analytics-gap-column",
    );
    expect(within(table).getByRole("link", { name: "Sep 21–27, 2026" })).toHaveAttribute(
      "href",
      `/reports/${REPORT_C}`,
    );
    const notSubmitted = within(table).getAllByRole("cell", { name: "Not submitted" });
    expect(notSubmitted).toHaveLength(2);
    expect(notSubmitted[0]).not.toHaveTextContent("No reports");
    const leadRow = screen.getByRole("rowheader", { name: "Alex" }).closest("tr");
    expect(within(expectDefined(leadRow)).getByRole("cell", { name: "No reports" })).toHaveClass(
      "analytics-gap-column",
    );
  });

  it("keeps the table scrolling inside a full-width wrapper with badge-fit phone columns", () => {
    render(
      <>
        <h2 id="history-heading">Status history</h2>
        <TrafficLightHistoryTable
          headingId="history-heading"
          periods={[period("2026-08-17", "2026-08-23", REPORT_A)]}
          rows={[
            {
              projectId: "alpha",
              projectName: "Alpha",
              statuses: ["green"],
              riskCounts: [0],
              newRiskCounts: [0],
            },
          ]}
          openRisks={[0]}
        />
      </>,
    );

    const table = screen.getByRole("table");
    expect(table.className).toContain("[--analytics-first-col:min(7.5rem,48cqw)]");
    expect(within(table).getByRole("rowheader", { name: "Alpha" })).toHaveClass("px-1", "sm:px-3");
    expect(table.className).toContain("sm:[--analytics-first-col:min(12rem,48cqw)]");
    expect(table.className).toContain("lg:[--analytics-first-col:16rem]");
    // Below `sm` a data column is as wide as the widest status badge, so the
    // pill scrolls with the table instead of overlapping the next cell.
    expect(table.className).toContain(`[--analytics-data-col:${String(MIN_STATUS_COL_REM)}rem]`);
    expect(table.className).toContain("[--analytics-gap-col:1.25rem]");
    const region = screen.getByRole("region", { name: "Status history" });
    expect(region).toHaveClass("w-full", "min-w-0", "max-w-full", "overflow-x-auto", "@container");
    // Without it the screen reader words in the cells widen the whole page.
    expect(region).toHaveClass("relative");
  });

  it("shows each period's submitted total and puts reporters with missed submissions first", () => {
    render(
      <LeadSubmissionsTable
        headingId="submissions-heading"
        rows={[
          {
            ...period("2026-08-17", "2026-08-23", REPORT_A),
            leads: [
              { leadId: "complete", leadName: "Complete", submittedSections: 1 },
              { leadId: "missed", leadName: "Missed", submittedSections: 1 },
            ],
          },
          {
            ...period("2026-08-24", "2026-08-30", REPORT_B),
            leads: [
              { leadId: "complete", leadName: "Complete", submittedSections: 1 },
              { leadId: "missed", leadName: "Missed", submittedSections: 0 },
            ],
          },
        ]}
      />,
    );

    const table = screen.getByRole("table", { name: "Reporter submissions" });
    expect(
      Array.from(table.querySelectorAll("tbody th")).map((header) => header.textContent),
    ).toEqual(["Missed", "Complete"]);
    const totalsRow = expectDefined(screen.getByRole("rowheader", { name: "Total" }).closest("tr"));
    expect(
      within(totalsRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    ).toEqual(["Submitted 1\u00A0of\u00A02", "Submitted 2\u00A0of\u00A02"]);
  });

  it("does not count a no-reports gap as a missed submission", () => {
    render(
      <LeadSubmissionsTable
        headingId="submissions-heading"
        rows={[
          {
            ...period("2026-08-17", "2026-08-23", REPORT_A),
            leads: [{ leadId: "lead-a", leadName: "Alex", submittedSections: 1 }],
          },
          {
            ...period("2026-09-21", "2026-09-27", REPORT_C),
            leads: [{ leadId: "lead-a", leadName: "Alex", submittedSections: 1 }],
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("cell", { name: "Submitted 1\u00A0of\u00A01" })).toHaveLength(2);
    const leadRow = screen.getByRole("rowheader", { name: "Alex" }).closest("tr");
    expect(within(expectDefined(leadRow)).getByRole("cell", { name: "No reports" })).toHaveClass(
      "analytics-gap-column",
    );
  });

  it("names the latest history header without changing newest-first order", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={[
          period("2026-08-17", "2026-08-23", REPORT_A),
          period("2026-08-24", "2026-08-30", REPORT_B),
        ]}
        rows={[
          {
            projectId: "alpha",
            projectName: "Alpha",
            statuses: ["green", "yellow"],
            riskCounts: [0, 0],
            newRiskCounts: [0, 0],
          },
        ]}
        openRisks={[0, 0]}
      />,
    );

    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Product",
      "Aug 24–30, 2026 Latest",
      "Aug 17–23, 2026",
    ]);
    expect(screen.getByText("Latest")).toBeVisible();
  });
});
