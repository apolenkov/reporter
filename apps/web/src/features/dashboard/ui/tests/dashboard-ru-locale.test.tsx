// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { mapReviewDashboardData, mapWeeklyDashboardData } from "../../model/dashboard";
import {
  QUEUE_NOW,
  queueLeadId,
  queueReport,
  queueSection,
} from "../../model/dashboard-queue.fixtures";
import { BlockedAtRiskTable } from "../blocked-at-risk-table";
import { KpiCards } from "../dashboard-source-slot/kpi-cards";
import { LeadSummaryTable } from "../dashboard-source-slot/lead-summary-table";

vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reminders: {
      dispatchPending: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
    },
    leadForm: {
      revoke: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
    },
  }),
}));

describe("Dashboard Russian locale", () => {
  it("renders dashboard KPI cards, escalations, and reporter queue in Russian", () => {
    const weeklyReport = {
      ...queueReport(
        [
          queueSection(queueLeadId(1), "Лид Один", "draft"),
          queueSection(queueLeadId(2), "Лид Два", "draft"),
        ],
        "open",
        3,
      ),
      submissionCount: 1,
    };
    const weekly = mapWeeklyDashboardData({ weeklyReport, now: QUEUE_NOW, locale: "ru" });
    const queue = mapReviewDashboardData({ weeklyReport, now: QUEUE_NOW, locale: "ru" });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider initialLocale="ru">
          <KpiCards data={weekly.kpi} />
          <BlockedAtRiskTable items={weekly.blockedAtRisk} />
          <LeadSummaryTable
            leads={queue.leads}
            expectedLeads={weekly.kpi.total}
            reportId={weeklyReport.reportId}
            onMutated={vi.fn()}
          />
        </I18nProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText("Отчёты лидов")).toBeInTheDocument();
    const reports = screen.getByRole("region", { name: /^Отчёты лидов:/ });
    expect(reports).toHaveTextContent("Моя группа 0 из 2");
    expect(reports).toHaveTextContent("вся организация 1 из 3");
    expect(reports).toHaveTextContent("2 ожидают в моей группе");
    expect(screen.getByText("Срок сдачи")).toBeInTheDocument();
    expect(screen.getByText("1 дн. 3 ч")).toBeInTheDocument();
    expect(screen.getByText("Риски и блокеры")).toBeInTheDocument();
    expect(screen.getByText("Заблокировано и под риском")).toBeInTheDocument();
    expect(screen.getByText("Очередь проверки")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Общая очередь действий: сначала проверка, затем актуальность и заполнение.",
      ),
    ).toBeInTheDocument();
  });
});
