// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { LeadSubmissionsTable } from "./lead-submissions.table";
import { PeriodComparisonTable } from "./period-comparison.table";
import { TrafficLightHistoryTable } from "./traffic-light-history.table";
import { TrendsSection } from "./trends-section/trends-section";

const PERIOD_A = {
  periodStart: "2026-04-06",
  periodEnd: "2026-04-12",
  reportId: "10000000-0000-4000-8000-000000000001",
  omissions: { risks: 0, decisions: 0, unknown: false },
};
const PERIOD_B = {
  periodStart: "2026-04-13",
  periodEnd: "2026-04-19",
  reportId: "10000000-0000-4000-8000-000000000002",
  omissions: { risks: 1, decisions: 0, unknown: false },
};

describe("Analytics Russian locale", () => {
  it("renders traffic-light history, submissions, comparison, and section error in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <TrafficLightHistoryTable
          headingId="ru-history"
          periods={[PERIOD_A, PERIOD_B]}
          rows={[
            {
              projectId: "p1",
              projectName: "Payments",
              statuses: ["green", "red"],
              riskCounts: [0, 1],
              newRiskCounts: [0, 1],
            },
          ]}
          openRisks={[0, 1]}
        />
        <LeadSubmissionsTable
          headingId="ru-submissions"
          rows={[
            {
              ...PERIOD_B,
              leads: [
                { leadId: "l1", leadName: "Иван Петров", submittedSections: 1 },
                { leadId: "l2", leadName: "Анна Сидорова", submittedSections: 0 },
              ],
            },
          ]}
        />
        <PeriodComparisonTable
          headingId="ru-comparison"
          periodA={PERIOD_A}
          periodB={PERIOD_B}
          rows={[
            {
              projectId: "p1",
              projectName: "Payments",
              statusA: "green",
              statusB: "red",
              riskCountA: 0,
              riskCountB: 2,
              riskDelta: 2,
            },
          ]}
        />
        <TrendsSection
          headingId="ru-error"
          title="Динамика"
          isError
          isLoading={false}
          isRetrying={false}
          onRetry={vi.fn()}
        >
          {null}
        </TrendsSection>
      </I18nProvider>,
    );

    expect(screen.getByText(/Ухудшился/)).toBeInTheDocument();
    expect(screen.getByText("Лид")).toBeInTheDocument();
    expect(screen.getByText(/Отправлено/)).toBeInTheDocument();
    expect(screen.getByText("Не отправлено")).toBeInTheDocument();
    expect(screen.getByText("Отправили 1 из 2")).toBeInTheDocument();
    expect(screen.getByText("Последняя")).toBeInTheDocument();
    expect(screen.getByText("Открытые риски")).toBeInTheDocument();
    expect(screen.getByText("Последний статус")).toBeInTheDocument();
    expect(screen.getByText("Изменение рисков")).toBeInTheDocument();
    expect(
      screen.getAllByText(
        "В статусах и числе рисков не учтены риски и решения, которые ещё дописываются:",
      ),
    ).toHaveLength(2);
    expect(screen.getByText("Не удалось загрузить эту динамику.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });
});
