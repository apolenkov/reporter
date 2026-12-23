// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { PortfolioOverviewTable } from "./portfolio-overview-table";

describe("Report sections portfolio overview Russian locale", () => {
  it.each([
    [true, "с учётом черновиков"],
    [false, "только отправленное"],
  ])("says which sections the overview counts, drafts=%s", (includesDrafts, scope) => {
    render(
      <I18nProvider initialLocale="ru">
        <PortfolioOverviewTable
          scope="lead"
          leads={[
            {
              id: "l1",
              name: "Иван Петров",
              worstStatus: "on-track",
              markedProductIds: [],
              currentCount: 1,
              nextCount: 0,
              riskCount: 0,
            },
          ]}
          includesDrafts={includesDrafts}
          onNavigate={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText(scope)).toBeVisible();
  });

  it("renders product and reporter overview bands in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <PortfolioOverviewTable
          products={[
            {
              id: "p1",
              initials: "PA",
              name: "Payments",
              status: "on-track",
              statusLabel: "В графике · Иван П.",
              leads: "Иван П.",
              hasContent: true,
              currentWeekCount: 2,
              nextWeekCount: 1,
              riskCount: 0,
            },
            {
              id: "p2",
              initials: "BI",
              name: "Billing",
              status: "empty",
              statusLabel: "Нет статуса",
              leads: "Не назначено",
              hasContent: false,
              currentWeekCount: 0,
              nextWeekCount: 0,
              riskCount: 0,
            },
          ]}
          onNavigate={vi.fn()}
        />
        <PortfolioOverviewTable
          scope="lead"
          leads={[
            {
              id: "l1",
              name: "Иван Петров",
              worstStatus: "at-risk",
              markedProductIds: [],
              currentCount: 3,
              nextCount: 2,
              riskCount: 1,
            },
          ]}
          onNavigate={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Обзор портфеля" })).toBeInTheDocument();
    expect(screen.getByText("2 продукта")).toBeInTheDocument();
    expect(
      screen.getByText("Продукты с записями открывают подробные разделы."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Payments В графике" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Billing" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Обзор по лидам" })).toBeInTheDocument();
    expect(screen.getByText("1 лид")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Иван П. Под риском" })).toBeInTheDocument();
  });
});
