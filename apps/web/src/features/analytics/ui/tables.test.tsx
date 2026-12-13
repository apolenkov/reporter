import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrafficLightHistoryOutput } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import { buildLeadSubmissionsTableData } from "./analytics-table-data";
import { LeadSubmissionsTable } from "./lead-submissions.table";
import { PeriodComparisonTable } from "./period-comparison.table";
import { TrafficLightHistoryTable } from "./traffic-light-history.table";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };

const periods = [
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", omissions: OMISSIONS },
  { periodStart: "2026-08-24", periodEnd: "2026-08-30", omissions: OMISSIONS },
] as const;

describe("TrafficLightHistoryTable", () => {
  it("renders the empty-state message when no periods", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={[]}
        rows={[]}
      />,
    );
    expect(screen.getByText(/no published periods/i)).toBeInTheDocument();
  });

  it("shows project rows with full dates, product status labels and a named keyboard region", async () => {
    render(
      <>
        <h2 id="history-heading">Traffic-light history</h2>
        <TrafficLightHistoryTable
          headingId="history-heading"
          periods={periods}
          rows={[
            {
              projectId: "alpha",
              projectName: "Alpha",
              statuses: ["green", null],
            },
            {
              projectId: "beta",
              projectName: "Beta",
              statuses: ["yellow", "red"],
            },
            { projectId: "gamma", projectName: "Gamma", statuses: ["green"] },
          ]}
        />
      </>,
    );
    const table = screen.getByRole("table", {
      name: "Traffic-light history data",
    });
    expect(table).toBeVisible();
    expect(table.closest(".sr-only")).toBeNull();
    for (const range of ["Aug 17\u201323, 2026", "Aug 24\u201330, 2026"])
      expect(
        within(table).getByRole("columnheader", { name: range }),
      ).toHaveAttribute("scope", "col");
    expect(
      within(table).getByRole("rowheader", { name: "Alpha" }),
    ).toHaveAttribute("scope", "row");
    const alpha = within(table)
      .getByRole("rowheader", { name: "Alpha" })
      .closest("tr");
    expect(
      within(expectDefined(alpha)).getByRole("cell", { name: "On track" }),
    ).toBeVisible();
    expect(
      within(expectDefined(alpha)).getByRole("cell", { name: "No status" }),
    ).toBeVisible();
    expect(
      within(table).getAllByRole("cell", { name: "No status" }),
    ).toHaveLength(2);
    expect(within(table).getByRole("cell", { name: "At risk" })).toBeVisible();
    expect(
      within(table).getByRole("cell", { name: "Blocked Slipped" }),
    ).toBeVisible();
    const region = screen.getByRole("region", {
      name: "Traffic-light history",
    });
    expect(region).toHaveAttribute("aria-labelledby", "history-heading");
    await userEvent.tab();
    expect(region).toHaveFocus();
  });

  it("orders projects by latest status severity, then name, without changing input rows", () => {
    const rows: TrafficLightHistoryOutput["rows"] = [
      {
        projectId: "green-a",
        projectName: "Green A",
        statuses: ["green", "green"],
      },
      {
        projectId: "yellow-a",
        projectName: "Yellow A",
        statuses: ["green", "yellow"],
      },
      { projectId: "empty", projectName: "Empty", statuses: [null, null] },
      { projectId: "red-a", projectName: "Red A", statuses: ["yellow", "red"] },
      {
        projectId: "yellow-b",
        projectName: "Yellow B",
        statuses: ["yellow", "green"],
      },
      { projectId: "red-b", projectName: "Red B", statuses: ["red", null] },
      {
        projectId: "green-b",
        projectName: "Green B",
        statuses: ["green", "green"],
      },
    ];
    const original = structuredClone(rows);
    render(
      <>
        <h2 id="history-heading">Traffic-light history</h2>
        <TrafficLightHistoryTable
          headingId="history-heading"
          periods={periods}
          rows={rows}
        />
      </>,
    );
    expect(
      screen.getAllByRole("rowheader").map((header) => header.textContent),
    ).toEqual([
      "Red A",
      "Yellow A",
      "Green A",
      "Green B",
      "Yellow B",
      "Empty",
      "Red B",
    ]);
    expect(rows).toEqual(original);
  });

  it("shows the latest period first while keeping statuses and changes tied to their original periods", () => {
    const history: TrafficLightHistoryOutput = {
      periods: [
        {
          periodStart: "2026-08-17",
          periodEnd: "2026-08-23",
          omissions: OMISSIONS,
        },
        {
          periodStart: "2026-08-24",
          periodEnd: "2026-08-30",
          omissions: OMISSIONS,
        },
        {
          periodStart: "2026-08-31",
          periodEnd: "2026-09-06",
          omissions: OMISSIONS,
        },
      ],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["yellow", "red", "green"],
        },
      ],
    };
    const original = structuredClone(history);
    render(
      <TrafficLightHistoryTable {...history} headingId="history-heading" />,
    );

    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual([
      "Project",
      "Aug 31\u2013Sep 6, 2026",
      "Aug 24\u201330, 2026",
      "Aug 17\u201323, 2026",
    ]);
    expect(
      screen.getAllByRole("cell").map((cell) => cell.textContent.trim()),
    ).toEqual(["On track ↑ Recovered", "Blocked", "At risk"]);
    expect(screen.getByText(/Period/)).toHaveTextContent(
      "Period Aug 31\u2013Sep 6, 2026: 1 project on track",
    );
    expect(history).toEqual(original);
  });
});

describe("LeadSubmissionsTable", () => {
  it("renders the empty-state message when no rows", () => {
    render(<LeadSubmissionsTable headingId="velocity-heading" rows={[]} />);
    expect(screen.getByText(/no submissions data/i)).toBeInTheDocument();
  });

  it("shows distinct same-name lead rows with submissions and absent-lead Missing in a named keyboard region", async () => {
    render(
      <>
        <h2 id="velocity-heading">Reporter submissions</h2>
        <LeadSubmissionsTable
          headingId="velocity-heading"
          rows={[
            {
              periodStart: "2026-08-17",
              periodEnd: "2026-08-23",
              omissions: OMISSIONS,
              leads: [
                { leadId: "lead-a", leadName: "Alex", submittedSections: 3 },
              ],
            },
            {
              periodStart: "2026-08-24",
              periodEnd: "2026-08-30",
              omissions: OMISSIONS,
              leads: [
                { leadId: "lead-b", leadName: "Alex", submittedSections: 5 },
              ],
            },
          ]}
        />
      </>,
    );
    const table = screen.getByRole("table", {
      name: "Reporter submissions",
    });
    expect(table).toBeVisible();
    expect(table.closest(".sr-only")).toBeNull();
    for (const range of ["Aug 17–23, 2026", "Aug 24–30, 2026"])
      expect(
        within(table).getByRole("columnheader", { name: range }),
      ).toHaveAttribute("scope", "col");
    expect(
      within(table).getAllByRole("rowheader", { name: "Alex" }),
    ).toHaveLength(2);
    expect(
      within(table).getAllByRole("cell", { name: "Submitted" }),
    ).toHaveLength(2);
    expect(
      within(table).getAllByRole("cell", { name: "Missing" }),
    ).toHaveLength(2);
    for (const cell of within(table).getAllByRole("cell", { name: "Missing" }))
      expect(cell).toHaveClass("text-muted-foreground");
    expect(table.querySelector(".font-mono")).toBeNull();
    const region = screen.getByRole("region", { name: "Reporter submissions" });
    expect(region).toHaveAttribute("aria-labelledby", "velocity-heading");
    await userEvent.tab();
    expect(region).toHaveFocus();
  });

  it("shows newest submissions first without changing lead membership or period values", () => {
    const rows = [
      {
        periodStart: "2026-08-17",
        periodEnd: "2026-08-23",
        omissions: OMISSIONS,
        leads: [
          { leadId: "alex", leadName: "Alex", submittedSections: 1 },
          { leadId: "blair", leadName: "Blair", submittedSections: 0 },
        ],
      },
      {
        periodStart: "2026-08-24",
        periodEnd: "2026-08-30",
        omissions: OMISSIONS,
        leads: [{ leadId: "alex", leadName: "Alex", submittedSections: 0 }],
      },
      {
        periodStart: "2026-08-31",
        periodEnd: "2026-09-06",
        omissions: OMISSIONS,
        leads: [{ leadId: "blair", leadName: "Blair", submittedSections: 1 }],
      },
    ];
    const original = structuredClone(rows);
    render(
      <LeadSubmissionsTable rows={rows} headingId="submissions-heading" />,
    );

    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual([
      "Reporter",
      "Aug 31–Sep 6, 2026",
      "Aug 24–30, 2026",
      "Aug 17–23, 2026",
    ]);
    const renderedRows = screen.getAllByRole("row").slice(1);
    expect(
      within(expectDefined(renderedRows[0]))
        .getAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    ).toEqual(["Missing", "Missing", "✓ Submitted"]);
    expect(
      within(expectDefined(renderedRows[1]))
        .getAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    ).toEqual(["✓ Submitted", "Missing", "Missing"]);
    expect(rows).toEqual(original);
  });

  it("retains the only submitted period without suggesting earlier columns", () => {
    render(
      <LeadSubmissionsTable
        headingId="submissions-heading"
        rows={[
          {
            periodStart: "2026-08-17",
            periodEnd: "2026-08-23",
            omissions: OMISSIONS,
            leads: [{ leadId: "alex", leadName: "Alex", submittedSections: 1 }],
          },
        ]}
      />,
    );
    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual(["Reporter", "Aug 17–23, 2026"]);
    expect(screen.getByRole("cell", { name: "Submitted" })).toBeVisible();
    expect(screen.queryByText(/Scroll horizontally/)).toBeNull();
  });
});

describe("buildLeadSubmissionsTableData", () => {
  it("keeps both leads' values when they share a display name", () => {
    const idA = "00000000-0000-4000-8000-00000000000a";
    const idB = "00000000-0000-4000-8000-00000000000b";

    const { data, series } = buildLeadSubmissionsTableData([
      {
        periodStart: "2026-04-15",
        periodEnd: "2026-04-21",
        omissions: OMISSIONS,
        leads: [
          { leadId: idA, leadName: "Alex", submittedSections: 3 },
          { leadId: idB, leadName: "Alex", submittedSections: 5 },
        ],
      },
    ]);

    expect(data).toHaveLength(1);
    const point = expectDefined(data[0]);
    expect(point.periodEnd).toBe("2026-04-21");
    // Keyed by UUID, the colliding name does not overwrite the first value.
    expect(point[idA]).toBe(3);
    expect(point[idB]).toBe(5);
    expect(series).toEqual([
      { dataKey: idA, name: "Alex" },
      { dataKey: idB, name: "Alex" },
    ]);
  });

  it("fills absent leads with zero across multiple periods", () => {
    const { data } = buildLeadSubmissionsTableData([
      {
        periodStart: "2026-07-14",
        periodEnd: "2026-07-20",
        omissions: OMISSIONS,
        leads: [{ leadId: "lead-a", leadName: "Lead A", submittedSections: 2 }],
      },
      {
        periodStart: "2026-07-21",
        periodEnd: "2026-07-27",
        omissions: OMISSIONS,
        leads: [{ leadId: "lead-b", leadName: "Lead B", submittedSections: 3 }],
      },
    ]);

    expect(data).toEqual([
      {
        periodStart: "2026-07-14",
        periodEnd: "2026-07-20",
        "lead-a": 2,
        "lead-b": 0,
      },
      {
        periodStart: "2026-07-21",
        periodEnd: "2026-07-27",
        "lead-a": 0,
        "lead-b": 3,
      },
    ]);
  });
});

describe("PeriodComparisonTable", () => {
  it("renders the empty-state message when no rows", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        rows={[]}
        periodA={{
          periodStart: "2026-08-17",
          periodEnd: "2026-08-23",
          omissions: OMISSIONS,
        }}
        periodB={{
          periodStart: "2026-08-24",
          periodEnd: "2026-08-30",
          omissions: OMISSIONS,
        }}
      />,
    );
    expect(screen.getByText(/no comparison data/i)).toBeInTheDocument();
  });

  it("renders missing status as No status and zero risks as 0", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        periodA={{
          periodStart: "2026-08-17",
          periodEnd: "2026-08-23",
          omissions: OMISSIONS,
        }}
        periodB={{
          periodStart: "2026-08-24",
          periodEnd: "2026-08-30",
          omissions: OMISSIONS,
        }}
        rows={[
          {
            projectId: "11111111-1111-4111-8111-111111111111",
            projectName: "Alpha",
            statusA: null,
            statusB: "green",
            riskCountA: 0,
            riskCountB: 0,
            riskDelta: 0,
          },
        ]}
      />,
    );
    expect(screen.getByRole("cell", { name: "No status" })).toBeVisible();
    expect(screen.getByRole("cell", { name: "On track" })).toBeVisible();
    expect(screen.getByRole("table").querySelector(".font-mono")).toBeNull();
    // a known zero is the literal '0' in all three risk columns, never a dash
    const zeros = screen.getAllByText("0");
    expect(zeros).toHaveLength(3);
    expect(screen.queryByText("\u2014")).toBeNull();
    expect(zeros[2]?.className).not.toContain("text-muted-foreground");
  });

  it.each([
    {
      periodA: {
        periodStart: "2026-08-17",
        periodEnd: "2026-08-23",
        omissions: OMISSIONS,
      },
      periodB: {
        periodStart: "2026-08-24",
        periodEnd: "2026-08-30",
        omissions: OMISSIONS,
      },
      explanation:
        "Latest period Aug 24–30, 2026 compared with previous period Aug 17–23, 2026. Risk change is latest minus previous.",
    },
    {
      periodA: {
        periodStart: "2026-08-24",
        periodEnd: "2026-08-30",
        omissions: OMISSIONS,
      },
      periodB: {
        periodStart: "2026-08-31",
        periodEnd: "2026-09-06",
        omissions: OMISSIONS,
      },
      explanation:
        "Latest period Aug 31–Sep 6, 2026 compared with previous period Aug 24–30, 2026. Risk change is latest minus previous.",
    },
  ])(
    "identifies $periodA → $periodB and labels the positive risk change",
    ({ periodA, periodB, explanation: expectedExplanation }) => {
      render(
        <PeriodComparisonTable
          headingId="comparison-heading"
          periodA={periodA}
          periodB={periodB}
          rows={[
            {
              projectId: "11111111-1111-4111-8111-111111111111",
              projectName: "Alpha",
              statusA: "green",
              statusB: "red",
              riskCountA: 1,
              riskCountB: 4,
              riskDelta: 3,
            },
          ]}
        />,
      );
      // Scoped to the delta cell itself, not container-wide, so this cannot
      // pass on the unrelated statusB="red" status cell if deltaClass's
      // red-mapping breaks. The semantic destructive token stands in for the
      // raw red utility so theme swaps cannot silently break the assertion.
      const deltaCell = screen.getByText("+3");
      expect(deltaCell.className).toContain("text-[var(--color-destructive)]");
      expect(screen.getByRole("table")).toHaveAccessibleName(
        "Period comparison data",
      );
      const explanation = screen.getByText(expectedExplanation);
      expect(explanation.tagName).toBe("P");
      expect(explanation.closest('[role="region"]')).toBeNull();
      expect(
        screen.getByRole("columnheader", { name: "Previous status" }),
      ).toBeVisible();
      expect(
        screen.getByRole("columnheader", { name: "Latest status" }),
      ).toBeVisible();
      expect(
        screen.getByRole("columnheader", { name: "Risk change" }),
      ).toBeVisible();
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual([
        "Project",
        "Latest status",
        "Previous status",
        "Latest risks",
        "Previous risks",
        "Risk change",
      ]);
      expect(
        screen.getAllByRole("cell").map((cell) => cell.textContent),
      ).toEqual(["Blocked", "On track", "4", "1", "+3"]);
    },
  );
});
