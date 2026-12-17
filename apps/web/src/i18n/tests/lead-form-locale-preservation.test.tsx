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
  expect(await screen.findByText("1. Перенести")).toBeVisible();
  const entry = await screen.findByRole("textbox", {
    name: "Добавить, что сделано — Payments, На этой неделе",
  });
  await user.type(entry, "Черновик этой недели");
  expect(
    await screen.findByRole("textbox", {
      name: "Добавить, что сделано — Payments, На этой неделе",
    }),
  ).toHaveValue("Черновик этой недели");
  await user.click(screen.getByRole("button", { name: "English" }));
  expect(await screen.findByText("1. Carry from last week")).toBeVisible();
  expect(
    screen.getByRole("textbox", {
      name: "Add what happened — Payments, This week",
    }),
  ).toHaveValue("Черновик этой недели");
  expect(document.documentElement.lang).toBe("en");
});
