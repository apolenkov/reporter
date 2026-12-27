// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { LeadForm } from "../../features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
import {
  REPORT_ID,
  Wrapper,
} from "../../features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures";
import { type AppLocale, DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "../config";
import { LocaleSwitcher } from "../locale-switcher";
import { I18nProvider } from "../provider";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function resetBrowserState(): void {
  document.cookie = `${LOCALE_COOKIE}=; max-age=0; path=/`;
  document.documentElement.lang = "";
}

function readLocaleFromCookie(): AppLocale {
  const prefix = `${LOCALE_COOKIE}=`;
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return resolveLocale(entry?.slice(prefix.length));
}

function mountPage() {
  return render(
    <I18nProvider initialLocale={readLocaleFromCookie()}>
      <LocaleSwitcher />
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </I18nProvider>,
  );
}

beforeEach(() => {
  resetBrowserState();
});

afterEach(() => {
  cleanup();
  resetBrowserState();
});

it("defaults to RU without a cookie, persists EN across reload, and switches back to RU without losing form input", async () => {
  const user = userEvent.setup();

  expect(readLocaleFromCookie()).toBe(DEFAULT_LOCALE);
  const firstVisit = mountPage();
  expect(await screen.findByRole("button", { name: "Прошлая неделя" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Русский" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
  expect(document.documentElement.lang).toBe("ru");

  await user.click(screen.getByRole("button", { name: "English" }));
  expect(await screen.findByRole("button", { name: "Last week" })).toBeVisible();
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  expect(document.documentElement.lang).toBe("en");
  expect(readLocaleFromCookie()).toBe("en");

  firstVisit.unmount();
  document.documentElement.lang = "";

  const reloadedEn = mountPage();
  expect(await screen.findByRole("button", { name: "Last week" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Interface language" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Русский" })).toHaveAttribute("aria-pressed", "false");
  expect(document.documentElement.lang).toBe("en");

  const enEntry = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  await user.type(enEntry, "Черновик после перезагрузки");
  expect(
    await screen.findByRole("textbox", {
      name: "Add what happened — Payments, This week",
    }),
  ).toHaveValue("Черновик после перезагрузки");

  await user.click(screen.getByRole("button", { name: "Русский" }));
  expect(await screen.findByRole("button", { name: "Прошлая неделя" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Язык интерфейса" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Русский" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
  expect(document.documentElement.lang).toBe("ru");
  expect(readLocaleFromCookie()).toBe("ru");
  expect(
    screen.getByRole("textbox", {
      name: "На этой неделе: добавить, что сделано\u00A0— Payments",
    }),
  ).toHaveValue("");
  // Leaving the field saved the text once, as a record of this week.
  expect(screen.getByText("Черновик после перезагрузки")).toBeVisible();

  reloadedEn.unmount();
  document.documentElement.lang = "";

  mountPage();
  expect(await screen.findByRole("button", { name: "Прошлая неделя" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Русский" })).toHaveAttribute("aria-pressed", "true");
  expect(document.documentElement.lang).toBe("ru");
});
