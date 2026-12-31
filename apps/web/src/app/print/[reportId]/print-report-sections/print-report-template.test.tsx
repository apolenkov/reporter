// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import type { RecordOmissionSummary } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { MapWeeklyReportResult } from "../../../../features/report-sections/model/weekly-report-groupers/weekly-report";

// Module mocks must be hoisted above the import-under-test.
vi.mock("../../../../features/report-sections/model/weekly-report-groupers/weekly-report", () => ({
  mapWeeklyReport: () =>
    ({
      portfolio: [
        {
          id: "product-1",
          initials: "CO",
          name: "Core",
          hasContent: true,
          status: "at-risk",
          statusLabel: "At Risk · Alex Lead",
          leads: "Alex Lead",
          currentWeekCount: 1,
          nextWeekCount: 1,
          riskCount: 1,
        },
      ],
      products: [
        {
          id: "product-1",
          authorIds: ["author-1"],
          initials: "CO",
          name: "Core",
          status: "at-risk",
          statusLabel: "At Risk",
          leads: "Alex Lead",
          currentWeek: [
            {
              id: "item-1",
              stageLead: "Build · AL",
              stage: "Build",
              owner: "AL",
              text: "Ship release",
              status: "in-progress",
            },
          ],
          nextWeek: [],
          risks: [],
          decisions: [
            {
              id: "decision-1",
              badge: "Core",
              owner: "AL",
              text: "Approve",
            },
          ],
          priorities: [],
        },
      ],
      submissionCount: 1,
      totalLeads: 2,
      submissionLabel: "1/2 submitted",
      periodStatus: "open",
      period: {
        id: "p1",
        periodStart: new Date("2026-06-01T00:00:00.000Z"),
        reportId: "r1",
        periodState: "open" as const,
        periodStatus: "open" as const,
        archived: false,
        weekLabel: "W1",
        dateRange: "Jun 1 – Jun 7",
        isCurrent: true,
      },
    }) satisfies MapWeeklyReportResult,
}));

import { PrintReportTemplate } from "./print-report-template";

const DATA = {
  recordOmissions: { risks: 0, decisions: 0, unknown: false },
  leadSections: [
    {
      reportSectionId: "section-activity",
      authorId: "author-activity",
      authorName: "Taylor Reed",
      activities: [
        {
          activityId: "activity-1",
          activityName: "Assistance rotation",
          status: "yellow",
          derivedStatus: "yellow",
        },
      ],
      items: [
        {
          id: "activity-item-1",
          activityId: "activity-1",
          type: "next",
          text: "Cover launch support",
          workflowStatus: "postponed",
          priorityRank: 2,
        },
      ],
      risks: [
        {
          id: "activity-risk-1",
          activityId: "activity-1",
          risk: "Coverage gap",
          impact: "Slow response",
          mitigation: "Add backup",
          severity: "at-risk",
        },
      ],
      decisions: [
        {
          id: "activity-decision-1",
          activityId: "activity-1",
          text: "Approve backup rotation",
        },
      ],
    },
  ],
} as never;

function renderPage(recordOmissions?: RecordOmissionSummary) {
  const data =
    recordOmissions === undefined ? DATA : ({ ...(DATA as object), recordOmissions } as never);
  return render(<PrintReportTemplate data={data} />);
}

describe("PrintReportTemplate — static CSS safety", () => {
  it("style textContent contains only static CSS keywords — no user-supplied interpolations", () => {
    const { container } = renderPage();
    const styleEl = container.querySelector("style");
    expect(styleEl).not.toBeNull();
    const css = styleEl?.textContent ?? "";

    expect(css).toContain("@media print");
    expect(css).toContain("@page");
    expect(css).toContain("body nav");
    expect(css).toContain(".no-print");
    expect(css).toContain("page-break");
  });

  it("style innerHTML does not contain script-injectable patterns — no XSS vector", () => {
    const { container } = renderPage();
    const styleEl = container.querySelector("style");
    const css = styleEl?.innerHTML ?? "";

    expect(css).not.toContain("<");
    expect(css).not.toContain(">");
    expect(css).not.toMatch(/javascript:/i);
    expect(css).not.toMatch(/expression\(/i);
  });

  it("style element innerHTML snapshot — any future user-data interpolation breaks this", () => {
    const { container } = renderPage();
    const styleEl = container.querySelector("style");
    expect(styleEl).not.toBeNull();
    expect(styleEl?.innerHTML).toMatchInlineSnapshot(`
      "
                  @media print {
                    html, body { margin: 0; padding: 0; background: #fff; }
                    body nav, body .no-print { display: none; }
                    .page-break-before { page-break-before: always; }
                    .print-section-heading, .print-entity-header, h4 {
                      break-after: avoid-page;
                      page-break-after: avoid;
                    }
                    .print-entity-header {
                      break-inside: avoid;
                      page-break-inside: avoid;
                    }
                    .print-table-caption {
                      break-after: avoid-page;
                      page-break-after: avoid;
                    }
                    /* The caption and the headings above keep the start of the table
                       on their page; the table itself may span pages while every
                       row stays whole and the head repeats on each page. */
                    table { break-inside: auto; page-break-inside: auto; }
                    thead { display: table-header-group; }
                    tr { break-inside: avoid; page-break-inside: avoid; }
                  }
                  @page {
                    size: A4;
                    margin: 15mm;
                  }
                "
    `);
  });
});

describe("PrintReportTemplate render outcome", () => {
  it("renders the ready marker plus summary, portfolio, and product records from SSR data", () => {
    const { container } = renderPage();

    expect(container.querySelector('[data-print-state="ready"]')).not.toBeNull();
    expect(screen.getByText("Executive Summary")).toBeInTheDocument();
    expect(screen.getByText("Portfolio Overview")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Object reports" })).toBeInTheDocument();
    expect(screen.queryByText("Product Reports")).not.toBeInTheDocument();
    expect(screen.queryByText("Activity Reports")).not.toBeInTheDocument();
    const table = within(screen.getByRole("table"));
    const rows = table.getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Assistance rotation");
    expect(rows[2]).toHaveTextContent("Core");
    const assistance = table.getByRole("row", { name: /Assistance rotation/ });
    expect(
      within(assistance)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["Assistance rotation", "At Risk", "Taylor Reed", "0", "1", "1"]);
    const names = screen.getAllByRole("heading", { name: /^(Assistance rotation|Core)$/ });
    expect(names.map((heading) => heading.textContent)).toEqual(["Assistance rotation", "Core"]);
    expect(screen.getByText("Cover launch support")).toBeInTheDocument();
    expect(screen.getByText(/Coverage gap.*Impact: Slow response/)).toBeInTheDocument();
    expect(screen.getByText("Approve backup rotation")).toBeInTheDocument();
    expect(screen.getByText("Postponed")).toBeInTheDocument();
    expect(screen.getByText("Priority")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Taylor Reed" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Core" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Core" })).toBeInTheDocument();
    expect(screen.getByText("Ship release")).toBeInTheDocument();
    expect(container.querySelector("header")).toHaveTextContent("1 of 2 reporters submitted");
    expect(screen.getByText("At-risk objects").parentElement).toHaveTextContent("2");
    expect(screen.getByText("Decisions").parentElement).toHaveTextContent("2");
  });

  it("puts every record on paper with its author, priority and stage", () => {
    const { container } = renderPage();
    const records = [...container.querySelectorAll("li")].map((row) => row.textContent);

    for (const text of [
      "Ship release",
      "Approve",
      "Cover launch support",
      "Coverage gap",
      "Approve backup rotation",
    ]) {
      expect(records.some((record) => record.includes(text))).toBe(true);
    }
    expect(screen.getByText("[Build · AL]")).toBeInTheDocument();
    expect(screen.getAllByText("Taylor Reed")).toHaveLength(2);
    expect(screen.getByText("Priority")).toBeInTheDocument();
  });

  it("uses the configured organization name as the heading and keeps the report id out of the footer", () => {
    const { container } = render(
      <PrintReportTemplate data={DATA} organizationName="Platform Engineering" />,
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Platform Engineering");
    const footer = container.querySelector("footer");
    expect(footer).not.toBeNull();
    expect(footer).toHaveTextContent("Generated");
    expect(footer?.textContent ?? "").not.toContain("r1");
    expect(footer?.textContent ?? "").not.toContain("Report ID");
  });

  it("uses the product Onest font in the print shell", () => {
    const { container } = renderPage();
    const style = container.querySelector("main")?.getAttribute("style") ?? "";

    expect(style).toContain("var(--font-onest)");
    expect(style).not.toContain("Inter");
  });

  it("stamps the generation time on the report's organization clock with its zone", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T21:30:00.000Z") });
    const data = { ...(DATA as object), organizationTimeZone: "Europe/Moscow" } as never;
    const { container } = render(<PrintReportTemplate data={data} />);
    vi.useRealTimers();

    // Already Dec 24 in Moscow while UTC and the host are on Dec 23.
    expect(container.querySelector("footer")).toHaveTextContent("Thu, Dec 24, 12:30 AM MSK");
  });

  it("keeps the generic heading when no organization name is supplied", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Software Development — Summary Report",
    );
  });
});

describe("PrintReportTemplate selection behind the summary", () => {
  it.each([
    ["draft", "en", "drafts included"],
    ["submitted", "en", "submitted only"],
    ["draft", "ru", "с учётом черновиков"],
    ["submitted", "ru", "без черновиков"],
  ] as const)("names the selection for a %s section in %s", (status, locale, selection) => {
    const { leadSections } = DATA as { readonly leadSections: readonly object[] };
    const data = {
      ...(DATA as object),
      leadSections: leadSections.map((section) => ({ ...section, status })),
    } as never;
    render(<PrintReportTemplate data={data} locale={locale} />);

    expect(screen.getAllByText(selection)).toHaveLength(2);
  });
});

describe("PrintReportTemplate record omissions", () => {
  it("prints nothing when no record is left out", () => {
    renderPage();

    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("prints the frozen totals apart from the submitted count", () => {
    const { container } = renderPage({
      risks: 2,
      decisions: 1,
      unknown: false,
    });

    expect(screen.getByRole("note", { name: "Records not shown" })).toHaveTextContent(
      "The report is incomplete. Still being written: 2 unfinished risks and 1 unfinished decision.",
    );
    expect(container.querySelector("header")).toHaveTextContent("1 of 2 reporters submitted");
  });

  it("prints no warning on a publication frozen before counts", () => {
    renderPage({ risks: 0, decisions: 0, unknown: true });

    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("renders the Russian print template when locale is ru", () => {
    const data = {
      ...(DATA as object),
      recordOmissions: { risks: 2, decisions: 1, unknown: false },
    } as never;
    const { container } = render(<PrintReportTemplate data={data} locale="ru" />);

    expect(
      screen.getByText("Разработка программного обеспечения: сводный отчёт"),
    ).toBeInTheDocument();
    expect(container.querySelector("header")).toHaveTextContent("Отправили отчёт: 1 из 2");
    expect(screen.getByText("Краткая сводка")).toBeInTheDocument();
    expect(screen.getByText("Обзор портфеля")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Отчёты по объектам" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Assistance rotation" })).toBeVisible();
    expect(screen.queryByText("Отчёты по продуктам")).not.toBeInTheDocument();
    expect(screen.queryByText("Отчёты по направлениям")).not.toBeInTheDocument();
    expect(screen.getByText("Отложено")).toBeInTheDocument();
    expect(screen.getByText(/Coverage gap.*Влияние: Slow response/)).toBeInTheDocument();
    expect(screen.getByRole("note", { name: "Записи не показаны" })).toHaveTextContent(
      /2 незавершённых риска и 1 незавершённое решение/,
    );
    expect(container.querySelector("footer")).toHaveTextContent("Сформировано");
    expect(container.querySelector("footer")).not.toHaveTextContent("ID отчёта");
  });
});
