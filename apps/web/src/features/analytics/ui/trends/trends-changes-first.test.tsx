import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrafficLightHistoryOutput } from "@weeklyreport/shared";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { TrafficLightHistoryTable } from "../traffic-light-history.table";
import { TrendsWindowToggle } from "./trends-window-toggle";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const periods = [
  { periodStart: "2026-08-03", periodEnd: "2026-08-09", reportId: "r1", omissions: OMISSIONS },
  { periodStart: "2026-08-10", periodEnd: "2026-08-16", reportId: "r2", omissions: OMISSIONS },
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", reportId: "r3", omissions: OMISSIONS },
  { periodStart: "2026-09-07", periodEnd: "2026-09-13", reportId: "r4", omissions: OMISSIONS },
] as const;

type Row = TrafficLightHistoryOutput["rows"][number];
function row(name: string, statuses: Row["statuses"], risks = 0): Row {
  return {
    projectId: name,
    projectName: name,
    statuses,
    riskCounts: [0, 0, 0, 0],
    newRiskCounts: [0, 0, 0, risks],
  };
}

const HISTORY: TrafficLightHistoryOutput = {
  periods,
  rows: [
    row("A unchanged", ["red", "red", "red", "red"]),
    row("B improved", ["red", "red", "red", "yellow"]),
    row("C worsened", ["green", "green", "green", "yellow"]),
    row("D missing", ["green", "green", null, "red"]),
    row("E risk only", ["green", "green", "green", "green"], 2),
  ],
  openRisks: [0, 0, 0, 3],
  newRisksWithoutProduct: [0, 0, 0, 1],
};

function renderHistory() {
  return render(
    <>
      <h2 id="history">Status history</h2>
      <TrafficLightHistoryTable {...HISTORY} headingId="history" />
    </>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("Changes-first history", () => {
  it("selects the initial layout with CSS before hydration", () => {
    const markup = renderToString(<TrafficLightHistoryTable {...HISTORY} headingId="history" />);
    const html = markup.replaceAll("&lt;", "<").replaceAll("&gt;", ">");
    expect(html).toContain("mobile-status-history");
    expect(html).toContain("[@media(width<=48rem)]:hidden");
    expect(html).toContain("[@media(width>48rem)]:hidden");
    expect(html).toContain("<table");
  });

  it("hides the hint when the whole history fits", () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
    const scroll = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(1200);
    try {
      renderHistory();
      expect(screen.getByRole("region", { name: "Status history" })).not.toHaveAttribute(
        "aria-describedby",
      );
      expect(screen.queryByText(/Scroll horizontally/u)).toBeNull();
    } finally {
      width.mockRestore();
      scroll.mockRestore();
    }
  });

  it("renders worsened then improved, leaves risk-only and incomparable visible, folds genuine unchanged", async () => {
    renderHistory();
    const table = screen.getByRole("table", { name: "Status history data" });
    const headers = within(table)
      .getAllByRole("rowheader")
      .map((element) => element.textContent);
    expect(headers.slice(0, 2)).toEqual(["C worsened", "B improved"]);
    expect(within(table).getByRole("rowheader", { name: /E risk only/u })).toBeVisible();
    expect(within(table).getByRole("rowheader", { name: /D missing/u })).toBeVisible();
    expect(within(table).queryByRole("rowheader", { name: "A unchanged" })).toBeNull();
    const fold = within(table).getByRole("button", {
      name: "Unchanged: 1 product, including 1 blocked",
    });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    fold.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(within(table).getByRole("rowheader", { name: "A unchanged" })).toBeVisible();
  });

  it("removes duplicate improved/worsened lists and keeps new-risk counts", () => {
    renderHistory();
    expect(screen.queryByRole("heading", { name: "Improved" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Worsened" })).toBeNull();
    expect(screen.getByText("2 new risks")).toBeVisible();
    expect(screen.getByText(/No product: 1 new risk/u)).toBeVisible();
  });

  it("uses the narrow product view with dated latest three and keyboard disclosure of older reports", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    renderHistory();
    expect(screen.queryByRole("table", { name: "Status history data" })).toBeNull();
    const list = screen.getByTestId("mobile-status-history");
    const product = within(list).getByRole("listitem", { name: "C worsened" });
    expect(product).toHaveTextContent("Earlier:");
    expect(within(product).getByText("Earlier:").parentElement).toHaveClass("grid");
    expect(within(product).getByText("Earlier:").closest("button")).toBeNull();
    expect(list.querySelector("details")).toHaveClass("mt-2");
    expect(within(product).getByText("On track Aug 10–16")).toBeVisible();
    expect(within(product).getByRole("button", { name: "All weeks: C worsened" })).toHaveClass(
      "whitespace-nowrap",
    );
    expect(product.parentElement).toHaveClass("space-y-2");
    expect(within(product).getAllByRole("link")).toHaveLength(3);
    expect(
      within(product).getByRole("link", { name: /At risk: C worsened, Sep 7–13, 2026, Open/u }),
    ).toHaveAttribute("href", "/reports/r4");
    expect(
      within(product).getByRole("link", { name: /On track: C worsened, Aug 17–23, 2026, Open/u }),
    ).toHaveAttribute("href", "/reports/r3");
    expect(
      within(product).getByRole("link", { name: /On track: C worsened, Aug 10–16, 2026, Open/u }),
    ).toHaveAttribute("href", "/reports/r2");
    expect(product).not.toHaveTextContent("No reports");
    const disclosure = within(product).getByRole("button", { name: "All weeks: C worsened" });
    disclosure.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(product).toHaveTextContent("No reports");
    expect(await within(product).findByRole("link", { name: "Aug 3–9, 2026" })).toBeVisible();
  });

  it("reveals a gap with exactly three reports and no older period", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    render(
      <TrafficLightHistoryTable
        periods={periods.slice(1)}
        rows={[
          {
            ...row("Three weeks", ["green", "green", "yellow"]),
            riskCounts: [0, 0, 0],
            newRiskCounts: [0, 0, 0],
          },
        ]}
        openRisks={[0, 0, 0]}
        headingId="history"
      />,
    );
    const product = screen.getByRole("listitem", { name: "Three weeks" });
    expect(within(product).getAllByRole("link")).toHaveLength(3);
    expect(product).not.toHaveTextContent("No reports");
    const all = within(product).getByRole("button", { name: "All weeks: Three weeks" });
    expect(all).toHaveAttribute("aria-expanded", "false");
    all.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(all).toHaveAttribute("aria-expanded", "true");
    expect(within(product).getByText("No reports", { exact: true })).toBeVisible();
    const links = within(product).getAllByRole("link");
    expect(links).toHaveLength(9);
    expect(links.some((link) => link.getAttribute("href") === "/reports/r1")).toBe(false);
    await userEvent.setup().keyboard("{Enter}");
    expect(product).not.toHaveTextContent("No reports");
  });

  it("names the first nonzero Russian count even when none are blocked", () => {
    render(
      <I18nProvider initialLocale="ru">
        <TrafficLightHistoryTable
          {...HISTORY}
          rows={[
            row("A", ["yellow", "yellow", "yellow", "yellow"]),
            row("B", ["green", "green", "green", "green"]),
          ]}
          headingId="history"
        />
      </I18nProvider>,
    );
    expect(screen.getByText(/Под риском 1 продукт, в графике 1/u)).toBeVisible();
  });

  it("labels appeared and disappeared separately from never-reported statuses", async () => {
    render(
      <TrafficLightHistoryTable
        {...HISTORY}
        rows={[
          row("Never", [null, null, null, null]),
          row("Appeared", [null, null, null, "red"]),
          row("Disappeared", ["red", "red", "red", null]),
        ]}
        headingId="history"
      />,
    );
    expect(screen.getByRole("rowheader", { name: "Appeared" }).closest("tr")).toHaveTextContent(
      "Status appeared",
    );
    expect(screen.getByRole("rowheader", { name: "Disappeared" }).closest("tr")).toHaveTextContent(
      "Status went missing",
    );
    expect(screen.queryByRole("rowheader", { name: "Never" })).toBeNull();
    const fold = screen.getByRole("button", { name: "No status: 1" });
    fold.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(screen.getByRole("rowheader", { name: "Never" })).toBeVisible();
  });

  it("sorts a single reported period by current severity", () => {
    render(
      <TrafficLightHistoryTable
        {...HISTORY}
        periods={[periods[0]]}
        rows={[row("A on track", ["green"]), row("Z blocked", ["red"]), row("M risk", ["yellow"])]}
        headingId="history"
      />,
    );
    const table = screen.getByRole("table", { name: "Status history data" });
    expect(
      within(table)
        .getAllByRole("rowheader")
        .slice(0, 3)
        .map((element) => element.textContent),
    ).toEqual(["Z blocked", "M risk", "A on track"]);
  });

  it("names long-term blocked and at-risk products in the unchanged Russian count", () => {
    const rows = [
      row("Blocked", ["red", "red", "red", "red"]),
      ...Array.from({ length: 2 }, (_, i) =>
        row(`Risk ${String(i)}`, ["yellow", "yellow", "yellow", "yellow"]),
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        row(`Track ${String(i)}`, ["green", "green", "green", "green"]),
      ),
    ];
    render(
      <I18nProvider initialLocale="ru">
        <TrafficLightHistoryTable {...HISTORY} rows={rows} headingId="history" />
      </I18nProvider>,
    );
    expect(
      screen.getByRole("button", {
        name: "Без изменений: 9 продуктов, из них заблокирован 1, под риском 2",
      }),
    ).toBeVisible();
  });

  it("keeps no-product risks visible when no product rows exist", () => {
    render(<TrafficLightHistoryTable {...HISTORY} rows={[]} headingId="history" />);
    expect(screen.getByText("No product statuses in range.")).toBeVisible();
    expect(screen.getByText("No product: 1 new risk")).toBeVisible();
  });

  it("retains 50 products, an 80-character name and all 52 year periods in mobile disclosure", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const date = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
    const weeks = Array.from({ length: 52 }, (_, i) => ({
      periodStart: date(5 + i * 7),
      periodEnd: date(11 + i * 7),
      reportId: `report-${i}`,
      omissions: OMISSIONS,
    }));
    const name = "X".repeat(80);
    const rows = Array.from({ length: 50 }, (_, i): Row => ({
      projectId: `p-${i}`,
      projectName: i === 49 ? name : `Product ${i}`,
      statuses: weeks.map((_, j) => (j === 51 ? "red" : "green")),
      riskCounts: weeks.map(() => 0),
      newRiskCounts: weeks.map(() => 0),
    }));
    render(
      <TrafficLightHistoryTable
        periods={weeks}
        rows={rows}
        openRisks={weeks.map(() => 0)}
        headingId="history"
      />,
    );
    const mobile = screen.getByTestId("mobile-status-history");
    const product = within(mobile).getByRole("listitem", { name });
    expect(within(mobile).getAllByRole("heading", { level: 3 })).toHaveLength(50);
    const heading = within(product).getByRole("heading", { name });
    expect(heading).toBeVisible();
    expect(heading).toHaveClass("max-w-full", "break-words");
    expect(heading.parentElement).toHaveClass("w-full", "min-w-0");
    fireEvent.click(within(product).getByText("All weeks"));
    await within(product).findByRole("link", { name: "Jan 5–11, 2026" });
    const reportLinks = within(product)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/reports/"));
    // Three compact links plus date+status for every expanded week.
    expect(reportLinks).toHaveLength(107);
    expect(reportLinks.some((link) => link.getAttribute("href") === "/reports/report-0")).toBe(
      true,
    );
    expect(reportLinks.some((link) => link.getAttribute("href") === "/reports/report-51")).toBe(
      true,
    );
  });

  it("has a visibly selected primary range button, not a disabled-looking secondary one", () => {
    render(<TrendsWindowToggle value="weeks" onChange={vi.fn()} />);
    const selected = screen.getByRole("button", { name: "12 weeks" });
    expect(selected).toHaveAttribute("data-variant", "default");
    expect(selected).toBeEnabled();
  });

  it("uses natural Russian counts with declension", () => {
    const rows = [
      ...Array.from({ length: 1 }, (_, index) =>
        row(`blocked-${index}`, ["red", "red", "red", "red"]),
      ),
      ...Array.from({ length: 2 }, (_, index) =>
        row(`risk-${index}`, ["yellow", "yellow", "yellow", "yellow"]),
      ),
      ...Array.from({ length: 10 }, (_, index) =>
        row(`track-${index}`, ["green", "green", "green", "green"]),
      ),
      ...Array.from({ length: 2 }, (_, index) => row(`none-${index}`, [null, null, null, null])),
    ];
    render(
      <I18nProvider initialLocale="ru">
        <TrafficLightHistoryTable {...HISTORY} rows={rows} headingId="history" />
      </I18nProvider>,
    );
    expect(
      screen.getByText(/Заблокирован 1 продукт, под риском 2, в графике 10, без статуса 2/u),
    ).toBeVisible();
    expect(screen.queryByText(/1 продукт: заблокировано/u)).toBeNull();
  });
});
