// @vitest-environment jsdom
// One lead, one whole year: fifty-two weekly cards open at once, and one of
// them counts fifty products. Every week stays reachable and the counts name
// their unit at the far end of the scale.
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { LeadHistoryList } from "../fill-from-button/lead-history-list";

const WEEKS_IN_YEAR = 52;

function weekEntry(week: number): HistoryEntry {
  return {
    id: `11111111-1111-4111-8111-${String(week).padStart(12, "0")}`,
    periodId: `22222222-2222-4222-8222-${String(week).padStart(12, "0")}`,
    weekLabel: `Week ${String(week)}`,
    dateRange: "May 11-17, 2026",
    status: "published",
    archived: false,
    submissionState: "submitted",
    submittedAt: "May 17",
    createdAt: "May 11",
    createdAtTitle: "May 11, 2026, 9:00 AM",
    lastEditAt: null,
    lastEditAtTitle: null,
    trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
    itemCount: 1,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    productCount: 1,
  };
}

describe("LeadHistoryList over a year of weeks", () => {
  const entries = Array.from({ length: WEEKS_IN_YEAR }, (_, index) => weekEntry(index + 1));

  it("shows every week of the year as its own card", () => {
    render(<LeadHistoryList entries={entries} />);

    expect(screen.getAllByRole("link")).toHaveLength(WEEKS_IN_YEAR);
    for (const week of [1, 20, 52]) {
      expect(screen.getByText(`Week ${String(week)}, May 11-17, 2026`)).toBeInTheDocument();
    }
  });

  it("counts fifty products of one week in Russian without losing the unit", () => {
    const wide = weekEntry(20);
    wide.trafficLights = { green: 50, yellow: 0, red: 0, empty: 0 };
    wide.productCount = 50;

    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryList entries={[wide]} />
      </I18nProvider>,
    );

    expect(screen.getByText("Всё в графике")).toBeVisible();
    expect(screen.getByText(/^50 продуктов в графике/)).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Подробнее/ }));
    expect(screen.getByText(/^50 продуктов в графике/)).toBeVisible();
  });
});
