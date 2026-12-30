// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { LeadHistoryList } from "./lead-history-list";

const entry: HistoryEntry = {
  id: "11111111-1111-4111-8111-111111111111",
  periodId: "22222222-2222-4222-8222-222222222222",
  periodStart: new Date("2026-05-11"),
  weekLabel: "Week 20",
  dateRange: "May 11-17, 2026",
  status: "draft",
  archived: false,
  submissionState: "not-submitted",
  submittedAt: null,
  createdAt: "May 15",
  createdAtTitle: "May 15, 2026, 9:00 AM",
  lastEditAt: "2 hours ago",
  lastEditAtTitle: "May 17, 2026, 3:00 PM",
  trafficLights: { green: 2, yellow: 0, red: 1, empty: 0 },
  itemCount: 5,
  riskCount: 1,
  decisionCount: 2,
  priorityCount: 3,
  productCount: 3,
};

const previous = {
  ...entry,
  id: "older",
  periodStart: new Date("2026-05-04"),
  weekLabel: "Week 19",
};

describe("LeadHistoryList", () => {
  it("shows only the first changed figure even at the display limit", () => {
    render(
      <LeadHistoryList
        limit={1}
        entries={[
          entry,
          { ...previous, riskCount: 3, trafficLights: { ...entry.trafficLights, red: 0 } },
        ]}
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Objects blocked: 0 → 1")).toBeVisible();
    expect(screen.queryByText(/Risks:/)).toBeNull();
  });

  it("does not bridge a missing week", () => {
    render(
      <LeadHistoryList
        entries={[entry, { ...previous, periodStart: new Date("2026-04-27"), itemCount: 10 }]}
      />,
    );
    expect(screen.getAllByText("No data for last week")).toHaveLength(2);
  });

  it("keeps the compiled link and archive badge and expands only the chosen week", () => {
    const compiled = {
      ...entry,
      href: "/reports/current",
      status: "published",
      submissionState: "unavailable",
      archived: true,
    } as const;
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryList
          entries={[
            compiled,
            {
              ...previous,
              href: "/reports/older",
              status: "published",
              submissionState: "unavailable",
              decisionCount: 0,
            },
          ]}
        />
      </I18nProvider>,
    );
    expect(screen.getByText("Архив")).toBeVisible();
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/reports/current");
    const toggle = screen.getByText("Решения: 0 → 2");
    fireEvent.click(toggle);
    const dates = screen.getAllByText("2 hours ago");
    expect(dates[0]).toBeVisible();
    expect(dates[1]).not.toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    fireEvent.click(toggle);
    expect(dates[0]).not.toBeVisible();
  });

  it("limits equality to displayed figures", () => {
    render(<LeadHistoryList entries={[entry, { ...previous, priorityCount: 9 }]} />);
    expect(screen.getByText("Same figures")).toBeVisible();
  });

  it("renders a compact history card with dates and traffic-light counts", () => {
    render(<LeadHistoryList entries={[entry]} />);

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/reporter/report/22222222-2222-4222-8222-222222222222",
    );
    expect(screen.getByText("Week 20, May 11-17, 2026")).toBeInTheDocument();
    expect(screen.getByText("Last edit")).not.toBeVisible();
    fireEvent.click(screen.getByText("No data for last week"));
    // Status counts name their unit and stay readable without color vision.
    expect(screen.getByText("2 objects on track")).toBeVisible();
    expect(screen.getByText("1 object blocked")).toBeVisible();
    expect(screen.queryByText(/0 objects/)).not.toBeInTheDocument();
    expect(
      screen.getByText("3 objects: 2 on track, 1 blocked · 5 items · 1 risk · 2 decisions"),
    ).toBeInTheDocument();
    expect(screen.getByText("Last edit")).toBeInTheDocument();
    const lastEdit = screen.getByText("2 hours ago");
    expect(lastEdit).toBeVisible();
    // A date that wraps under its label stays at the right edge.
    expect(lastEdit).toHaveClass("ml-auto", "text-right");
    expect(screen.getByText("Last edit")).toHaveClass("flex-1", "basis-20");
    expect(screen.getByText("May 17, 2026, 3:00 PM")).toBeVisible();
    expect(fireEvent.click(lastEdit)).toBe(true);
    expect(screen.queryByText("Products")).not.toBeInTheDocument();
    expect(screen.queryByText("Versions")).not.toBeInTheDocument();
  });

  it.each([
    [{ green: 2, yellow: 1, red: 1, empty: 0 }, "var(--color-destructive)"],
    [{ green: 2, yellow: 1, red: 0, empty: 0 }, "var(--color-status-dot-at-risk)"],
    [{ green: 2, yellow: 0, red: 0, empty: 0 }, "var(--color-brand-accent)"],
    [{ green: 2, yellow: 0, red: 0, empty: 1 }, "var(--color-border)"],
  ])("colors the card edge by the worst status of %o", (trafficLights, color) => {
    render(<LeadHistoryList entries={[{ ...entry, status: "submitted", trafficLights }]} />);

    expect(screen.getByRole("link").style.borderLeft).toBe(`3px solid ${color}`);
  });

  it("keeps the edge of a draft neutral", () => {
    render(<LeadHistoryList entries={[entry]} />);

    expect(screen.getByRole("link").style.borderLeft).toBe("3px solid var(--color-border)");
  });

  it.each([
    [
      { green: 8, yellow: 0, red: 0, empty: 4 },
      "12 объектов: 8 в графике, 4 без статуса · 5 позиций · 1 риск · 2 решения",
    ],
    [
      { green: 0, yellow: 1, red: 1, empty: 0 },
      "2 объекта: 1 под риском, 1 заблокирован · 5 позиций · 1 риск · 2 решения",
    ],
    [{ green: 3, yellow: 0, red: 0, empty: 0 }, "Всё в графике · 5 позиций · 1 риск · 2 решения"],
    [{ green: 0, yellow: 0, red: 0, empty: 0 }, "Нет статусов · 5 позиций · 1 риск · 2 решения"],
  ])("summarizes the product statuses %o in Russian", (trafficLights, summary) => {
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryList entries={[{ ...entry, trafficLights }]} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText("Нет данных за прошлую неделю"));
    expect(screen.getByText(summary)).toBeVisible();
  });

  it("counts marks without a risk apart from the statuses, in the reader's language", () => {
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryList entries={[{ ...entry, markedWithoutRiskCount: 2 }]} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText("Нет данных за прошлую неделю"));
    expect(
      screen.getByText(/ · Объектов со статусом, но без риска или блокера: 2 · /),
    ).toBeVisible();
  });

  it("adds a chip for products without a status only when there are any", () => {
    const { rerender } = render(<LeadHistoryList entries={[entry]} />);
    expect(screen.queryByText(/without a status/)).not.toBeInTheDocument();

    rerender(
      <LeadHistoryList
        entries={[{ ...entry, trafficLights: { green: 8, yellow: 0, red: 0, empty: 4 } }]}
      />,
    );
    fireEvent.click(screen.getByText("No data for last week"));
    expect(screen.getByText("4 objects without a status")).toBeVisible();
    expect(screen.queryByText(/All on track/)).not.toBeInTheDocument();
  });

  it("shows the publication time even when a submission exists", () => {
    render(
      <LeadHistoryList
        entries={[
          {
            ...entry,
            status: "submitted",
            submissionState: "submitted",
            submittedAt: "3 hours ago",
            publishedAt: "1 hour ago",
          },
        ]}
      />,
    );

    expect(screen.getByText("3 hours ago")).toBeInTheDocument();
    expect(screen.getAllByText("Published")).not.toHaveLength(0);
    expect(screen.getByText("1 hour ago")).toBeInTheDocument();
  });

  it("does not claim a compiled published period was not submitted", () => {
    render(
      <LeadHistoryList
        entries={[
          {
            ...entry,
            status: "published",
            submissionState: "unavailable",
            publishedAt: "1 hour ago",
          },
        ]}
      />,
    );

    expect(screen.getAllByText("Published")).not.toHaveLength(0);
    expect(screen.queryByText("Not submitted")).not.toBeInTheDocument();
  });

  it.each([
    [{ green: 1, yellow: 0, red: 0, empty: 0 }, "1 объект в графике"],
    [{ green: 3, yellow: 0, red: 0, empty: 0 }, "3 объекта в графике"],
    [{ green: 0, yellow: 5, red: 0, empty: 0 }, "5 объектов под риском"],
    [{ green: 0, yellow: 0, red: 1, empty: 0 }, "1 объект заблокирован"],
    [{ green: 0, yellow: 0, red: 2, empty: 0 }, "2 объекта заблокировано"],
    [{ green: 0, yellow: 0, red: 0, empty: 21 }, "21 объект без статуса"],
  ])("names the unit of the chip %o in Russian", (trafficLights, chip) => {
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryList entries={[{ ...entry, trafficLights }]} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText("Нет данных за прошлую неделю"));
    expect(screen.getByText(chip)).toBeVisible();
  });

  it("labels a reopened period as reopened with its last publication time", () => {
    render(
      <LeadHistoryList
        entries={[
          {
            ...entry,
            status: "reopened",
            reopened: true,
            publishedAt: "8 min ago",
          },
        ]}
      />,
    );

    expect(screen.getByText("Reopened")).toBeInTheDocument();
    expect(screen.queryByText("Published")).not.toBeInTheDocument();
    expect(screen.getByText("Last published")).toBeInTheDocument();
    expect(screen.getByText("8 min ago")).toBeInTheDocument();
  });

  it("keeps Last published for a resubmitted section of a reopened period", () => {
    render(
      <LeadHistoryList
        entries={[
          {
            ...entry,
            status: "submitted",
            reopened: true,
            publishedAt: "8 min ago",
          },
        ]}
      />,
    );

    expect(screen.queryByText("Reopened")).not.toBeInTheDocument();
    expect(screen.getByText("Last published")).toBeInTheDocument();
  });
});
