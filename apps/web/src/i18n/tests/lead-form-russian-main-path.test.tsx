// @vitest-environment jsdom

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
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
        saveDraft={(input, current) => {
          saved.push(input);
          const draft = input as { version: number; items: ReportSectionReadModel["items"] };
          return Promise.resolve({
            ...current,
            version: draft.version + 1,
            items: draft.items.map((item) => ({
              ...item,
              id: item.id || crypto.randomUUID(),
              stableId: item.stableId || crypto.randomUUID(),
            })),
          });
        }}
      >
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </I18nProvider>,
  );

  const carry = await screen.findByTestId("guided-carry-step");
  expect(screen.getByText("1. Разобрать прошлую неделю")).toBeVisible();
  const destination = screen.getByRole("group", {
    name: "Назначение: Завершить миграцию шлюза",
  });
  await user.click(within(destination).getByRole("button", { name: "Эта неделя" }));
  expect(screen.getByText(/Прошлая неделя останется без изменений/i)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Применить" }));
  await waitFor(() =>
    expect(screen.getByText("Перенесено в черновик этой недели (1)")).toBeVisible(),
  );
  expect(carry).toBeVisible();

  await user.click(screen.getByRole("button", { name: /^2\. Записать и запланировать/ }));
  expect(await screen.findByText("Завершить миграцию шлюза")).toBeVisible();
  const entry = await screen.findByRole("textbox", {
    name: "На этой неделе: добавить, что сделано\u00A0— Payments",
  });
  await user.type(entry, "Новая позиция этой недели");
  await user.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(await screen.findByText("Новая позиция этой недели")).toBeVisible();
  expect(saved.length).toBeGreaterThan(0);

  await user.click(screen.getByRole("button", { name: /3\. Проверить и отправить/ }));
  expect(await screen.findByTestId("guided-preview-step")).toBeVisible();
  expect(
    screen.getByText("Просмотр раздела · как видит руководитель (только чтение)"),
  ).toBeVisible();
  expect(screen.getByText("Новая позиция этой недели")).toBeVisible();
  await user.click(
    screen.getAllByRole("button", { name: "Вернуться к\u00A0черновику" })[0] as HTMLButtonElement,
  );
  expect(await screen.findByText("Новая позиция этой недели")).toBeVisible();
});
