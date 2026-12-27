import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../i18n/provider";
import { ReminderExecutionList } from "./reminder-execution-list";

const { copyToClipboard } = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(_: string) => Promise<boolean>>(() => Promise.resolve(true)),
}));
vi.mock("../../../../../shared/lib/runtime/clipboard", () => ({ copyToClipboard }));

it("writes the planned and the sent moment on the organization's clock", () => {
  render(
    <I18nProvider initialLocale="ru">
      <ReminderExecutionList
        timeZone="Europe/Moscow"
        executions={[
          {
            id: "execution",
            ruleId: "rule",
            reportId: "report",
            status: "sent",
            scheduledFor: new Date("2026-12-25T15:00:00.000Z"),
            sentAt: new Date("2026-12-31T21:30:00.000Z"),
            recipientEmail: "lead@example.test",
            errorMessage: null,
          },
        ]}
      />
    </I18nProvider>,
  );

  const row = screen.getByTestId("reminder-execution-execution");
  expect(row).toHaveTextContent("пт, 25 дек., 18:00 МСК");
  expect(row).toHaveTextContent("пт, 1 янв., 00:30 МСК");
});

it("says a failed send in words and keeps the server's text in the details", async () => {
  const error = "550 mailbox unavailable for 3f2b8c1a-9d4e-4f6a-8b2c-5e7d9a1c4b6f";
  const user = userEvent.setup();
  render(
    <I18nProvider initialLocale="ru">
      <ReminderExecutionList
        timeZone="Europe/Moscow"
        executions={[
          {
            id: "failed-execution",
            ruleId: "rule",
            reportId: "report",
            status: "failed",
            scheduledFor: new Date("2026-12-25T15:00:00.000Z"),
            sentAt: null,
            recipientEmail: "lead@example.test",
            errorMessage: error,
          },
        ]}
      />
    </I18nProvider>,
  );

  const row = screen.getByTestId("reminder-execution-failed-execution");
  expect(row).toHaveTextContent("Отправка не удалась");
  expect(row).not.toHaveTextContent("mailbox unavailable");
  expect(row.textContent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/u);
  expect(screen.queryByText(error)).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Показать детали для lead@example.test" }));
  expect(screen.getByText(error)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Копировать текст ошибки" }));
  expect(copyToClipboard).toHaveBeenCalledWith(error);
});
