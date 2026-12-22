// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { WeeklyProductReport } from "../../../report-sections";
import { ProductAccordion } from "../product/product-accordion/product-accordion";
import { ArchiveRestoreActions } from "../weekly/archive-restore-actions";
import { ReportEmptyState } from "../weekly/weekly-report-content/weekly-report-empty-state";
import { resolveTerminalNotice } from "../weekly/weekly-report-content/weekly-report-page-helpers";
import { WeeklyReportSkeleton } from "../weekly/weekly-report-query-transition/weekly-report-skeleton";
import { HEAD_DEPARTMENT_LABEL } from "./head-report-chrome";

vi.mock("../../../period", () => ({
  ArchivePeriodDialog: () => null,
  HeadPublishLockAction: () => <div data-testid="publish-lock" />,
  PeriodNavigationSkeleton: () => <div data-testid="period-nav-skeleton" />,
  PeriodNavigator: () => <div data-testid="period-nav" />,
}));

vi.mock("../../../slides", () => ({
  SlideSkeleton: () => <div data-testid="slide-skeleton" />,
}));

const PRODUCT_REPORT: WeeklyProductReport = {
  id: "prod-1",
  authorIds: ["lead-1"],
  initials: "PA",
  name: "Payments",
  status: "at-risk",
  statusLabel: "Под риском",
  leads: "Иван П.",
  currentWeek: [
    {
      id: "i1",
      stageLead: "Разработка · ИП",
      stage: "Разработка",
      owner: "ИП",
      text: "Выпустить релиз",
      status: "in-progress",
      priorityRank: 1,
      comments: [],
      canReview: false,
    },
  ],
  nextWeek: [],
  risks: [],
  decisions: [
    {
      id: "d1",
      badge: "Payments",
      owner: "ИП",
      text: "Утвердить бюджет",
      comments: [],
      canReview: false,
    },
  ],
  priorities: [],
};

describe("Report pages Russian locale", () => {
  it("renders head chrome, product accordion, archive action, skeleton, and empty state in Russian", () => {
    const notice = resolveTerminalNotice(
      { isError: false, error: null, data: { status: "no-period" } },
      "ru",
    );
    expect(notice?.title).toBe("Нет активного отчётного периода");

    render(
      <I18nProvider initialLocale="ru">
        {HEAD_DEPARTMENT_LABEL}
        <ProductAccordion report={PRODUCT_REPORT} defaultOpen />
        <ArchiveRestoreActions
          archived={false}
          periodStatus="published"
          periodLabel="Неделя 16"
          onArchive={vi.fn()}
          onRestore={vi.fn()}
          onClearFailure={vi.fn()}
          mutationState={{
            isLifecyclePending: false,
            archiveLabel: "В архив",
            restoreLabel: "Восстановить",
          }}
        />
        <ReportEmptyState periodLabel="Неделя 16" submissionCount={0} />
        <WeeklyReportSkeleton />
      </I18nProvider>,
    );

    expect(screen.getByText("Сводный отчёт")).toBeInTheDocument();
    expect(screen.getByText("Текущая неделя")).toBeInTheDocument();
    expect(screen.getByText("1 позиция")).toBeInTheDocument();
    expect(screen.getByText("Приоритет 1")).toBeInTheDocument();
    expect(screen.getByText("В работе")).toBeInTheDocument();
    expect(screen.getByText("Решения")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Переместить этот отчёт в архив" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Нет данных отчёта за Неделя 16")).toBeInTheDocument();
    expect(
      screen.getByText("За этот период ещё не отправлено ни одного раздела."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Загрузка отчёта о статусе" })).toBeInTheDocument();
  });
});
