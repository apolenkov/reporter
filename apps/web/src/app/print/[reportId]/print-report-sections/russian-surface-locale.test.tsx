// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { DecisionCard } from "../../../../features/period/ui/decision-card";
import { collectDecisionErrors } from "../../../../features/period/ui/decision-edit-dialog-helpers";
import { DecisionEditDialog } from "../../../../features/period/ui/decision-edit-dialog-model/decision-edit-dialog";
import type { Product } from "../../../../features/report-sections";
import { mapWeeklyReport } from "../../../../features/report-sections";
import { RiskCard } from "../../../../features/review/ui/review-acknowledge-bar/risk-card";
import { I18nProvider } from "../../../../i18n/provider";
import { PrintReportTemplate } from "./print-report-template";

const TEST_PRODUCT: Product = {
  id: "prod-1",
  name: "Payments",
  overallStatus: "on-track",
  stages: [
    {
      stageName: "Development",
      status: "on-track",
      ownership: "mine",
      assignee: "Иван Петров",
    },
    {
      stageName: "Testing",
      status: "on-track",
      ownership: "mine",
      assignee: "Иван Петров",
    },
  ],
};

function makeWeeklyReportData(): WeeklyReportReadModel {
  return {
    reportId: "rep-ru-1",
    periodStart: new Date("2026-06-01T00:00:00.000Z"),
    periodEnd: new Date("2026-06-07T00:00:00.000Z"),
    deadline: new Date("2026-06-05T15:00:00.000Z"),
    periodState: "open",
    periodStatus: "open",
    archived: false,
    weekLabel: "W23",
    submissionCount: 1,
    totalLeads: 2,
    activeDeadlineReminderRuleId: null,
    recordOmissions: { risks: 0, decisions: 0, unknown: false },
    publicationOmissions: { risks: 0, decisions: 0, unknown: false },
    escalations: [],
    portfolioOverview: [
      {
        productId: "prod-1",
        productName: "Payments",
        worstStatus: "yellow",
        stageCount: 1,
        leadIds: ["lead-1"],
        leadNames: ["Иван Петров"],
      },
    ],
    leadSections: [
      {
        reportSectionId: "sec-1",
        reportId: "rep-ru-1",
        authorId: "lead-1",
        authorName: "Иван Петров",
        authorRole: "lead",
        version: 1,
        status: "submitted",
        submittedAt: new Date("2026-06-05T12:00:00.000Z"),
        late: false,
        projects: [
          {
            projectId: "prod-1",
            projectName: "Payments",
            trafficLight: "yellow",
            ownedStages: [
              { stageId: "st-dev", stageName: "Development", sortOrder: 1, status: "yellow" },
            ],
            stageSet: [{ stageId: "st-dev", stageName: "Development", sortOrder: 1 }],
            ownerGroupId: "group-1",
          },
        ],
        referencedProjects: [],
        items: [
          {
            id: "item-1",
            stableId: "stable-item-1",
            projectId: "prod-1",
            activityId: null,
            type: "current",
            text: "Обновить платёжный шлюз",
            tag: "delivery",
            workflowStatus: "in_progress",
            carriedOver: false,
            stageNames: ["Development"],
          },
        ],
        risks: [
          {
            id: "risk-1",
            stableId: "stable-risk-1",
            projectId: "prod-1",
            activityId: null,
            risk: "Задержка сертификата",
            impact: "Сдвиг релиза",
            mitigation: "Подготовить резервный канал",
            severity: "at-risk",
            stageNames: ["Development"],
          },
        ],
        decisions: [],
        activities: [],
        reviews: [],
      },
    ],
  };
}

describe("Russian locale surfaces", () => {
  it("renders Russian validation errors and heading in DecisionEditDialog", async () => {
    render(
      <I18nProvider initialLocale="ru">
        <DecisionEditDialog
          open
          decision={null}
          defaultOwner="Иван Петров"
          products={[TEST_PRODUCT]}
          defaultProductId={TEST_PRODUCT.id}
          stagesForProduct={() => ["Development", "Testing"]}
          onSave={vi.fn()}
          onCancel={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Добавить решение")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Сохранить решение" }));

    expect(await screen.findByText("Текст решения: обязательное поле")).toBeVisible();
    expect(screen.getByText("Влияние: обязательное поле")).toBeVisible();
    expect(screen.getByText("Выберите хотя бы один этап.")).toBeVisible();

    const publishedErrors = collectDecisionErrors({
      text: "Утвердить бюджет",
      impact: "",
      availableStages: ["Development"],
      effectiveStageNames: ["Development"],
      publishedLocked: true,
      locale: "ru",
    });
    expect(publishedErrors.impact).toBe(
      "Это решение уже опубликовано. Восстановите влияние или укажите новое.",
    );
  });

  it("renders Russian unfinished-record labels on RiskCard and DecisionCard", () => {
    render(
      <I18nProvider initialLocale="ru">
        <div>
          <RiskCard
            risk={{
              id: "risk-draft",
              productId: "prod-1",
              productName: "Payments",
              stageNames: ["Development"],
              severity: "at-risk",
              text: "Задержка интеграции",
              impact: "",
              mitigation: "",
              draftSaveState: "local",
            }}
            readOnly={false}
            sectionAuthorName="Иван Петров"
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />
          <DecisionCard
            decision={{
              id: "dec-draft",
              productId: "prod-1",
              productName: "Payments",
              stageNames: ["Development"],
              text: "Выбрать поставщика",
              owner: "Иван Петров",
              impact: "",
              deadline: null,
              draftSaveState: "saved",
            }}
            readOnly={false}
            publishedLocked={false}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />
        </div>
      </I18nProvider>,
    );

    expect(screen.getByTestId("risk-unfinished-note")).toHaveTextContent(
      "Не сохранено, не завершено — видите только вы.",
    );
    expect(screen.getByTestId("decision-unfinished-note")).toHaveTextContent(
      "Сохранено, не завершено — видите только вы.",
    );
  });

  it("maps and renders the printable report in Russian", () => {
    const data = makeWeeklyReportData();
    const mapped = mapWeeklyReport(data, "ru");
    expect(mapped.submissionLabel).toBe("Отправлено: 1/2");
    expect(mapped.products[0]?.statusLabel).toBe("Под риском");
    expect(mapped.products[0]?.risks[0]?.text).toContain("Влияние:");
    expect(mapped.products[0]?.risks[0]?.text).toContain("Меры:");

    render(<PrintReportTemplate data={data} locale="ru" />);

    expect(screen.getByText(/Отправили отчёт: 1 из 2 лидов/)).toBeVisible();
    expect(screen.getAllByText("Под риском").length).toBeGreaterThan(0);
    expect(screen.getByText(/Разработка · ИП/)).toBeVisible();
    expect(screen.getByText(/Влияние: Сдвиг релиза/)).toBeVisible();
    expect(screen.queryByText(/At Risk/)).toBeNull();
    expect(screen.queryByText(/Development/)).toBeNull();
    expect(screen.queryByText(/Impact:/)).toBeNull();
  });
});
