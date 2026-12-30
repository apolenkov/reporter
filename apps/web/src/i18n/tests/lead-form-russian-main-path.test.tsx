// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
import { planServer } from "../../features/report-pages/ui/lead/shell/tests/guided-carry.fixtures";
import {
  PROJECT_ID,
  REPORT_ID,
  Wrapper,
} from "../../features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures";
import { I18nProvider } from "../provider";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const PRIOR_ITEM: ReportSectionReadModel["items"][number] = {
  id: "a0000000-0000-4000-8000-000000000071",
  stableId: "a0000000-0000-4000-8000-000000000072",
  projectId: PROJECT_ID,
  activityId: null,
  type: "current",
  text: "Завершить миграцию шлюза",
  tag: "delivery",
  workflowStatus: "in_progress",
  carriedOver: false,
  stageNames: ["Development"],
};

it("runs the Russian main path: carry, entry and preview", async () => {
  const user = userEvent.setup();
  const saved: unknown[] = [];
  render(
    <I18nProvider initialLocale="ru">
      <Wrapper
        predecessorItem={PRIOR_ITEM}
        resolvePlan={planServer([PRIOR_ITEM])}
        saveDraft={(input, current) => {
          saved.push(input);
          const draft = input as { version: number; items: ReportSectionReadModel["items"] };
          return Promise.resolve({
            ...current,
            version: draft.version + 1,
            items: draft.items.map((item) => ({
              ...item,
              id: item.id ?? crypto.randomUUID(),
              stableId: item.stableId ?? crypto.randomUUID(),
            })),
          });
        }}
      >
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </I18nProvider>,
  );

  const carry = await screen.findByTestId("guided-carry-step");
  expect(screen.getByRole("button", { name: "Прошлая неделя" })).toBeVisible();
  expect(screen.getByText(/Прошлая неделя не.меняется/u)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /^Что с.ней\? Завершить миграцию шлюза/u }));
  await user.click(screen.getByRole("menuitem", { name: /^Продолжаем на.этой неделе$/u }));
  await waitFor(() => {
    expect(screen.getByTestId("guided-carried-summary")).toHaveTextContent(
      "Завершить миграцию шлюза",
    );
  });
  expect(carry).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Эта и следующая" }));
  expect(await screen.findByText("Завершить миграцию шлюза")).toBeVisible();
  const entry = await screen.findByRole("textbox", {
    name: "На этой неделе: добавить, что сделано\u00A0— Payments",
  });
  await user.type(entry, "Новая позиция этой недели");
  await user.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(await screen.findByText("Новая позиция этой недели")).toBeVisible();
  expect(saved.length).toBeGreaterThan(0);

  await user.click(screen.getByRole("button", { name: "Проверка" }));
  expect(await screen.findByTestId("guided-preview-step")).toBeVisible();
  expect(screen.getByText("Так раздел увидит руководитель")).toBeVisible();
  expect(screen.getByText("Новая позиция этой недели")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Вернуться к.черновику/u })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Эта и следующая" }));
  expect(screen.queryByTestId("guided-preview-step")).not.toBeInTheDocument();
  expect(await screen.findByText("Новая позиция этой недели")).toBeVisible();
});
