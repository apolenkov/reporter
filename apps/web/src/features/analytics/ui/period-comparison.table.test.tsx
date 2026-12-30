import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import enCommon from "../../../i18n/messages/en/common.json";
import ruCommon from "../../../i18n/messages/ru/common.json";
import { I18nProvider } from "../../../i18n/provider";
import { MIN_STATUS_COL_REM } from "./analytics-table";
import { PeriodComparisonTable } from "./period-comparison.table";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";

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

  it.each([
    ["ru", "Объект без названия"],
    ["en", "Unnamed object"],
  ] as const)("labels an unnamed risk row in %s without renaming a real object", (locale, name) => {
    render(
      <I18nProvider initialLocale={locale}>
        <PeriodComparisonTable
          headingId="comparison-heading"
          {...periodPair}
          rows={[
            { ...row("", [null, null], 2), projectId: "missing", riskCountB: 2 },
            row("Unknown", ["green", "red"]),
          ]}
        />
      </I18nProvider>,
    );

    expect(screen.getAllByRole("rowheader").map((header) => header.textContent)).toEqual([
      "Unknown",
      name,
    ]);
    expect(screen.getByRole("rowheader", { name }).closest("tr")).toHaveTextContent(/2\s*0\s*\+2$/);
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
