import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { ReminderExecutionList } from "./reminder-execution-list";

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
