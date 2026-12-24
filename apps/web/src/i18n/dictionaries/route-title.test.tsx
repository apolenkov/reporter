// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { LOCALE_COOKIE } from "../config";
import { LocaleSwitcher } from "../locale-switcher";
import { I18nProvider } from "../provider";

const openPage = (title: string) => {
  document.title = title;
  render(
    <I18nProvider initialLocale="ru">
      <LocaleSwitcher />
    </I18nProvider>,
  );
};
const chooseEnglish = () => userEvent.click(screen.getByRole("button", { name: "English" }));

describe("route title after a language change", () => {
  afterEach(() => {
    cleanup();
    document.title = "";
    document.cookie = `${LOCALE_COOKIE}=; max-age=0; path=/`;
  });

  it.each([
    ["История · Отдел · Центр", "History · Отдел · Центр"],
    ["Пользователи\u00A0— Администрирование · Отдел", "Users — Admin · Отдел"],
    ["Неделя 16 · Отдел", "Неделя 16 · Отдел"],
  ])("turns %s into %s", async (before, after) => {
    openPage(before);
    expect(document.title).toBe(before);

    await chooseEnglish();
    await waitFor(() => {
      expect(document.title).toBe(after);
    });
  });

  it("translates a title that the router restores later", async () => {
    openPage("История · Отдел");
    await chooseEnglish();

    document.title = "Динамика · Отдел";
    await waitFor(() => {
      expect(document.title).toBe("Trends · Отдел");
    });
  });
});
