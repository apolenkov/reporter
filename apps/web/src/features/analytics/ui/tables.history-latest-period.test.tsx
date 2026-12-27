import { fireEvent, render, screen, within } from "@testing-library/react";
import type { TrafficLightHistoryOutput, TrafficLightStatus } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import enCommon from "../../../i18n/messages/en/common.json";
import ruCommon from "../../../i18n/messages/ru/common.json";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { MIN_STATUS_COL_REM } from "./analytics-table";
import { LeadSubmissionsTable } from "./lead-submissions.table";
import { PeriodComparisonTable } from "./period-comparison.table";
import { TrafficLightHistoryTable } from "./traffic-light-history.table";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";

const periods = [
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", reportId: REPORT_A, omissions: OMISSIONS },
  { periodStart: "2026-08-24", periodEnd: "2026-08-30", reportId: REPORT_B, omissions: OMISSIONS },
] as const;

const noRisks = [0, 0] as const;

type Status = TrafficLightHistoryOutput["rows"][number]["statuses"][number];

function transitionRow(previous: Status | undefined, latest: Status | undefined) {
  const statuses: Status[] = [previous ?? null, latest ?? null];
  const single = latest === undefined;
  return {
    projectId: "a",
    projectName: "A",
    statuses: single ? statuses.slice(0, 1) : statuses,
    riskCounts: single ? [0] : [0, 0],
    newRiskCounts: single ? [0] : [0, 0],
  };
}

function expectMarker(cell: HTMLElement, word: string | null): void {
  if (word === null) {
    expect(cell).not.toHaveTextContent(/Recovered|Slipped|Status appeared|Status went missing/);
    return;
  }
  const marker = within(cell).getByText(word);
  expect(marker).toHaveClass("text-muted-foreground");
  if (word === "Recovered" || word === "Slipped") {
    expect(marker.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      word === "Recovered" ? "↑" : "↓",
    );
  }
  expect(screen.getAllByText(word)).toHaveLength(1);
}

function expectStickyNames(table: HTMLElement): void {
  for (const name of [
    within(table).getAllByRole("columnheader")[0],
    ...within(table).getAllByRole("rowheader"),
  ]) {
    expect(name).toHaveClass(
      "sticky",
      "left-0",
      "bg-[var(--color-background)]",
      "whitespace-normal",
      "break-words",
    );
    expect(name).not.toHaveClass("hyphens-auto");
    expect(name?.className).toMatch(/z-10|z-20/);
  }
}

// The totals line below the leads is a phrase and may wrap at any width.
function expectUnwrappedStatuses(table: HTMLElement): void {
  for (const cell of table.querySelectorAll("tbody td")) {
    if (/On track|At risk|Blocked|No status|Submitted|Missing/.test(cell.textContent))
      expect(cell).toHaveClass("sm:whitespace-nowrap", "max-sm:break-words");
  }
}

describe("History latest period", () => {
  it.each([
    { count: 3, width: 768, hiddenClasses: ["xl:hidden"] },
    { count: 5, width: 1440, hiddenClasses: ["xl:hidden"] },
    { count: 6, width: 1440, hiddenClasses: [] },
  ] as const)(
    "sizes $count weeks and sets the scroll hint at $width px",
    ({ count, hiddenClasses }) => {
      const date = (day: number) => new Date(Date.UTC(2026, 7, day)).toISOString().slice(0, 10);
      const weeks = Array.from({ length: count }, (_, index) => ({
        ...periods[0],
        periodStart: date(3 + index * 7),
        periodEnd: date(9 + index * 7),
        reportId: String(index),
      }));
      const zeros = weeks.map(() => 0);
      const row = {
        ...transitionRow("green", "red"),
        statuses: weeks.map(() => "green" as const),
        riskCounts: zeros,
        newRiskCounts: zeros,
      };
      const { container } = render(
        <TrafficLightHistoryTable
          headingId="history"
          periods={weeks}
          rows={[row]}
          openRisks={zeros}
        />,
      );
      expect(screen.getByRole("table").style.minWidth).toBe(
        `calc(var(--analytics-first-col) + ${String(count - 1)} * var(--analytics-data-col) + var(--analytics-change-col, var(--analytics-data-col)))`,
      );
      const hint = container.querySelector("#history-scroll-hint");
      expect(hint).toHaveClass("flex");
      expect(hint?.className.split(" ").filter((name) => name.endsWith("hidden"))).toEqual(
        hiddenClasses,
      );
    },
  );

  it("reserves room for the change marker only in the latest column", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={periods}
        rows={[transitionRow("green", "red")]}
        openRisks={noRisks}
      />,
    );
    const table = screen.getByRole("table");
    const columns = table.querySelectorAll("col");
    expect(columns[1]).toHaveClass("sm:w-[var(--analytics-change-col)]");
    expect(columns[2]).not.toHaveClass("sm:w-[var(--analytics-change-col)]");
    expect(table.style.minWidth).toContain("--analytics-change-col");
  });

  it("counts every latest status with product badges, including missing values", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={periods}
        rows={[
          {
            projectId: "a",
            projectName: "A",
            statuses: ["red", "green"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
          {
            projectId: "b",
            projectName: "B",
            statuses: ["red", "yellow"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
          {
            projectId: "c",
            projectName: "C",
            statuses: ["green", "red"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
          {
            projectId: "d",
            projectName: "D",
            statuses: ["red", null],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
          {
            projectId: "e",
            projectName: "E",
            statuses: ["red"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
        ]}
        openRisks={noRisks}
      />,
    );
    const summary = screen.getByText(/Period/);
    expect(summary.closest('[role="region"]')).toBeNull();
    expect(summary.textContent).toBe(
      "Period Aug 24\u201330, 2026: 1 product blocked, 1 product at risk, 1 product on track, 2 products without status",
    );
    const latest = screen.getByRole("columnheader", {
      name: "Aug 24\u201330, 2026 Latest",
    });
    expect(latest).toHaveClass("bg-[var(--color-surface-muted)]");
    expect(screen.getByRole("columnheader", { name: "Aug 17\u201323, 2026" })).not.toHaveClass(
      "bg-[var(--color-surface-muted)]",
    );
    for (const row of screen.getAllByRole("rowheader")) {
      const cells = within(expectDefined(row.closest("tr"))).getAllByRole("cell");
      expect(cells[0]).toHaveClass("bg-[var(--color-surface-muted)]");
      expect(cells[1]).not.toHaveClass("bg-[var(--color-surface-muted)]");
    }
  });

  it("omits zero-count groups and includes only latest-column counts", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={periods}
        rows={[
          {
            projectId: "a",
            projectName: "A",
            statuses: ["red", "green"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
          {
            projectId: "b",
            projectName: "B",
            statuses: ["yellow", "green"],
            riskCounts: noRisks,
            newRiskCounts: noRisks,
          },
        ]}
        openRisks={noRisks}
      />,
    );
    expect(screen.getByText(/Period/).textContent).toBe(
      "Period Aug 24\u201330, 2026: 2 products on track",
    );
  });

  const transitions: readonly [
    TrafficLightStatus | null | undefined,
    TrafficLightStatus | null | undefined,
    string | null,
  ][] = [
    ["red", "yellow", "Recovered"],
    ["red", "green", "Recovered"],
    ["yellow", "green", "Recovered"],
    ["green", "yellow", "Slipped"],
    ["green", "red", "Slipped"],
    ["yellow", "red", "Slipped"],
    ["red", "red", null],
    ["yellow", "yellow", null],
    ["green", "green", null],
    [null, "red", "Status appeared"],
    ["green", null, "Status went missing"],
    [null, null, null],
    [undefined, "red", "Status appeared"],
    ["green", undefined, "Status went missing"],
    [undefined, undefined, null],
  ];
  it.each(transitions)("marks %s → %s as %s only in the latest cell", (previous, latest, word) => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={periods}
        rows={[transitionRow(previous, latest)]}
        openRisks={noRisks}
      />,
    );
    const fold = screen.queryByRole("button", { name: /Unchanged: 1 product|No status: 1/ });
    if (fold) fireEvent.click(fold);
    const projectRow = expectDefined(screen.getByRole("rowheader", { name: "A" }).closest("tr"));
    const cells = within(projectRow).getAllByRole("cell");
    expect(cells[1]).not.toHaveTextContent(/Recovered|Slipped|Status appeared|Status went missing/);
    expectMarker(expectDefined(cells[0]), word);
  });

  it("does not mark a single published period", () => {
    render(
      <TrafficLightHistoryTable
        headingId="history-heading"
        periods={[periods[0]]}
        rows={[
          {
            projectId: "a",
            projectName: "A",
            statuses: ["red"],
            riskCounts: [0],
            newRiskCounts: [0],
          },
        ]}
        openRisks={[0]}
      />,
    );
    const projectRow = expectDefined(screen.getByRole("rowheader", { name: "A" }).closest("tr"));
    expect(within(projectRow).getByRole("cell")).not.toHaveTextContent(
      /Recovered|Slipped|Status appeared|Status went missing/,
    );
    expect(screen.getByRole("columnheader", { name: "Aug 17\u201323, 2026 Latest" })).toBeVisible();
    expect(screen.queryByText(/Scroll horizontally/)).toBeNull();
  });
});

describe("Native table affordances", () => {
  it("keeps all captions hidden, names sticky and opaque, and statuses unwrapped", () => {
    render(
      <>
        <h2 id="history-heading">Status history</h2>
        <TrafficLightHistoryTable
          headingId="history-heading"
          periods={periods}
          rows={[
            {
              projectId: "a",
              projectName: "Alpha",
              statuses: ["green", "green"],
              riskCounts: noRisks,
              newRiskCounts: noRisks,
            },
          ]}
          openRisks={noRisks}
        />
        <h2 id="lead-heading">Reporter submissions</h2>
        <LeadSubmissionsTable
          headingId="lead-heading"
          rows={[
            {
              ...periods[0],
              leads: [
                { leadId: "a", leadName: "Alex", submittedSections: 1 },
                { leadId: "b", leadName: "Blair", submittedSections: 0 },
              ],
            },
          ]}
        />
        <h2 id="comparison-heading">Period comparison</h2>
        <PeriodComparisonTable
          headingId="comparison-heading"
          periodA={periods[0]}
          periodB={periods[1]}
          rows={[
            {
              projectId: "a",
              projectName: "Alpha",
              statusA: "yellow",
              statusB: "green",
              riskCountA: 1,
              riskCountB: 0,
              riskDelta: -1,
            },
          ]}
        />
      </>,
    );
    for (const table of screen.getAllByRole("table")) {
      expect(table.querySelector("caption")).toHaveClass("sr-only");
      expectStickyNames(table);
      expectUnwrappedStatuses(table);
    }
    const submitted = screen.getByRole("cell", { name: "Submitted" });
    expect(submitted.querySelector('[aria-hidden="true"]')).toHaveTextContent("✓");
    const notSubmitted = screen.getByRole("cell", { name: "Not submitted" });
    expect(notSubmitted).not.toHaveClass("text-muted-foreground");
    expect(notSubmitted.querySelector("svg")).not.toBeNull();
    const comparison = screen.getByRole("region", {
      name: "Period comparison",
    });
    expect(comparison).toHaveAttribute("tabindex", "0");
    expect(comparison).toHaveAttribute("aria-labelledby", "comparison-heading");
    expect(comparison).toHaveClass("focus-visible:ring-[var(--color-primary)]");
    expect(comparison).toHaveAttribute("aria-describedby", "comparison-heading-scroll-hint");
    expect(
      screen.getByText(/Scroll horizontally/, {
        selector: "#comparison-heading-scroll-hint",
      }),
    ).toHaveClass("text-xs", "xl:hidden");
  });
});

describe("Trends real frozen ranges", () => {
  const ranges = [
    {
      periodStart: "2026-06-17",
      periodEnd: "2026-06-17",
      omissions: OMISSIONS,
      label: "Jun 17, 2026",
    },
    {
      periodStart: "2026-06-17",
      periodEnd: "2026-06-23",
      omissions: OMISSIONS,
      label: "Jun 17–23, 2026",
    },
    {
      periodStart: "2026-06-17",
      periodEnd: "2026-07-16",
      omissions: OMISSIONS,
      label: "Jun 17–Jul 16, 2026",
    },
    {
      periodStart: "2026-06-17",
      periodEnd: "2026-07-17",
      omissions: OMISSIONS,
      label: "Jun 17–Jul 17, 2026",
    },
    {
      periodStart: "2026-12-20",
      periodEnd: "2027-01-19",
      omissions: OMISSIONS,
      label: "Dec 20, 2026–Jan 19, 2027",
    },
    {
      periodStart: "2026-06-17",
      periodEnd: "2027-06-17",
      omissions: OMISSIONS,
      label: "Jun 17, 2026–Jun 17, 2027",
    },
  ];
  it.each(ranges)("renders $label in all three tables and the summary", ({ label, ...period }) => {
    const frozenPeriod = { ...period, reportId: REPORT_A };
    render(
      <>
        <TrafficLightHistoryTable
          headingId="history-heading"
          periods={[frozenPeriod]}
          rows={[
            {
              projectId: "a",
              projectName: "Alpha",
              statuses: ["green"],
              riskCounts: [0],
              newRiskCounts: [0],
            },
          ]}
          openRisks={[0]}
        />
        <LeadSubmissionsTable
          headingId="lead-heading"
          rows={[
            {
              ...frozenPeriod,
              leads: [{ leadId: "a", leadName: "Alex", submittedSections: 1 }],
            },
          ]}
        />
        <PeriodComparisonTable
          headingId="comparison-heading"
          periodA={frozenPeriod}
          periodB={null}
          rows={[
            {
              projectId: "a",
              projectName: "Alpha",
              statusA: "green",
              statusB: null,
              riskCountA: 0,
              riskCountB: 0,
              riskDelta: 0,
            },
          ]}
        />
      </>,
    );
    expect(screen.getByRole("columnheader", { name: `${label} Latest` })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: label })).toBeVisible();
    expect(screen.getByText(`Period ${label}: 1 product on track`)).toBeVisible();
    expect(
      screen.getByText(
        `Latest period — compared with previous period ${label}. Risk change is latest minus previous.`,
      ),
    ).toBeVisible();
  });
});

describe("Trends table layout", () => {
  const periodPair = {
    periodA: {
      periodStart: "2026-08-17",
      periodEnd: "2026-08-23",
      reportId: REPORT_A,
      omissions: OMISSIONS,
    },
    periodB: {
      periodStart: "2026-08-24",
      periodEnd: "2026-08-30",
      reportId: REPORT_B,
      omissions: OMISSIONS,
    },
  };
  type Light = "green" | "red" | null;
  const row = (
    projectName: string,
    [statusA, statusB]: readonly [Light, Light],
    riskDelta = 0,
  ) => ({
    projectId: projectName,
    projectName,
    statusA,
    statusB,
    riskCountA: 0,
    riskCountB: 0,
    riskDelta,
  });

  it("shares one fixed grid, a light row border and right-aligned numbers", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[row("Alpha", ["green", "red"], 1)]}
      />,
    );
    const table = screen.getByRole("table");
    expect(table).toHaveClass("table-fixed", "[&_td]:tabular-nums");
    expect(table.className).toContain("[&_tr]:border-[var(--color-border)]");
    expect(table.querySelectorAll("col")).toHaveLength(6);
    expect(screen.getByRole("columnheader", { name: "Risk change" })).toHaveClass("text-right");
    expect(screen.getByText("+1")).toHaveClass("text-right");
  });

  it("keeps hyphenated project names whole instead of wrapping at the hyphen", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[row("Platform e-commerce", ["green", "red"])]}
      />,
    );
    expect(screen.getByText("e-commerce")).toHaveClass("whole-word");
  });

  it("orders comparison rows by latest status severity, then name", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[
          row("Beta", ["green", "green"], 0),
          row("Zulu", ["green", "red"], 2),
          row("Alpha", ["red", "green"], -1),
        ]}
      />,
    );
    expect(screen.getAllByRole("rowheader").map((header) => header.textContent)).toEqual([
      "Zulu",
      "Alpha",
      "Beta",
    ]);
  });

  it("folds an unchanged comparison behind a disclosure", () => {
    const { container } = render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[row("Alpha", ["green", "green"]), row("Beta", [null, null])]}
      />,
    );
    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(details?.querySelector("summary")).toHaveTextContent(
      "No status or risk changes between these periods.",
    );
  });

  it("leaves a comparison with changes unfolded", () => {
    const { container } = render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[row("Alpha", ["green", "red"], 1)]}
      />,
    );
    expect(container.querySelector("details")).toBeNull();
  });

  it("keeps the phone data column wide enough for the widest status badge", () => {
    render(
      <PeriodComparisonTable
        headingId="comparison-heading"
        {...periodPair}
        rows={[row("Alpha", ["green", "red"])]}
      />,
    );
    const table = screen.getByRole("table");
    const phoneColumn = /\[--analytics-data-col:(\d+(?:\.\d+)?)rem\]/.exec(table.className);
    // Below `sm` every data column fits the whole badge — the thirteen-letter
    // Russian "Blocked" is the widest label — so the pill scrolls inside the
    // region instead of overlapping the neighbouring cell.
    expect(Number(phoneColumn?.[1])).toBeGreaterThanOrEqual(MIN_STATUS_COL_REM);
    // The badge stays one unbroken pill from `sm` on, so `sm` keeps the same
    // minimum; only `lg` widens the column further.
    expect(table.className).toContain("sm:[--analytics-data-col:9rem]");
    expect(table.className).toContain("lg:[--analytics-data-col:9.5rem]");
  });

  it("keeps every screen status label short enough to fit the phone column", () => {
    const screenLabels = [enCommon, ruCommon].flatMap((messages) =>
      Object.values(messages.statusLabels).map((labels) => labels.screen),
    );
    // Fourteen text-xs characters plus glyph, gap and badge padding still fit
    // inside the phone column of MIN_STATUS_COL_REM.
    expect(Math.max(...screenLabels.map((label) => label.length))).toBeLessThanOrEqual(14);
  });
});
