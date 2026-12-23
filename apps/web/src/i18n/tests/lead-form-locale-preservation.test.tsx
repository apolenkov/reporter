// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
import {
  REPORT_ID,
  Wrapper,
} from "../../features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures";
import { LocaleSwitcher } from "../locale-switcher";
import enGuided from "../messages/en/guided.json";
import ruGuided from "../messages/ru/guided.json";
import { I18nProvider } from "../provider";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("switches the lead weekly form language without losing unsaved input", async () => {
  const user = userEvent.setup();
  render(
    <I18nProvider initialLocale="ru">
      <LocaleSwitcher />
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </I18nProvider>,
  );
  expect(await screen.findByText("1. Разобрать прошлую неделю")).toBeVisible();
  const entry = await screen.findByRole("textbox", {
    name: "На этой неделе: добавить, что сделано\u00A0— Payments",
  });
  await user.type(entry, "Черновик этой недели");
  expect(
    await screen.findByRole("textbox", {
      name: "На этой неделе: добавить, что сделано\u00A0— Payments",
    }),
  ).toHaveValue("Черновик этой недели");
  await user.click(screen.getByRole("button", { name: "English" }));
  expect(await screen.findByText("1. Review last week")).toBeVisible();
  expect(
    screen.getByRole("textbox", {
      name: "Add what happened — Payments, This week",
    }),
  ).toHaveValue("Черновик этой недели");
  expect(document.documentElement.lang).toBe("en");
});

it("uses matching step meanings in English and Russian", () => {
  expect(ruGuided.stepper.step1.title).toBe("1. Разобрать прошлую неделю");
  expect(enGuided.stepper.step1.title).toBe("1. Review last week");
  expect(ruGuided.stepper.step2.title).toBe("2. Записать и запланировать");
  expect(enGuided.stepper.step2.title).toBe("2. Write & plan");
  expect(ruGuided.stepper.step3.title).toBe("3. Проверить и отправить");
  expect(enGuided.stepper.step3.title).toBe("3. Review & submit");
});

it("keeps non-breaking spaces in the Russian carried-list labels", () => {
  expect(ruGuided.carry.listLabel).toContain("с\u00A0прошлой");
  expect(ruGuided.carry.carriedTitle).toContain("в\u00A0черновик");
  expect(ruGuided.carry.carriedListLabel).toContain("в\u00A0текущем");
});
