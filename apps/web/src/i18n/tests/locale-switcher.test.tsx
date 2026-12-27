// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { LocaleSwitcher } from "../locale-switcher";
import { I18nProvider, useAppLocale, useTranslations } from "../provider";

afterEach(() => {
  cleanup();
  document.cookie = "NEXT_LOCALE=; max-age=0; path=/";
  document.documentElement.lang = "";
});

function DraftInput() {
  const t = useTranslations("common");
  const locale = useAppLocale();
  const [value, setValue] = useState("");
  return (
    <form aria-label="Draft form">
      <p>{t("language.label")}</p>
      <p data-testid="locale">{locale}</p>
      <input
        aria-label="Draft text"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
    </form>
  );
}

describe("LocaleSwitcher", () => {
  it("defaults to Russian, exposes a labelled group and switches with the keyboard while keeping unsaved input", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider initialLocale="ru">
        <LocaleSwitcher />
        <DraftInput />
      </I18nProvider>,
    );
    const group = screen.getByRole("group", { name: "Язык интерфейса" });
    expect(group).toBeInTheDocument();
    const ru = screen.getByRole("button", { name: "Русский" });
    const en = screen.getByRole("button", { name: "English" });
    expect(ru).toHaveAttribute("aria-pressed", "true");
    expect(en).toHaveAttribute("aria-pressed", "false");
    expect(group).toHaveClass("h-11");
    expect(group).not.toHaveClass("xl:h-[var(--toolbar-control-h)]");
    expect(group).not.toHaveClass("border");
    for (const button of [ru, en]) {
      expect(button).toHaveClass("h-full");
      expect(button).not.toHaveAttribute("aria-label");
    }
    await user.type(screen.getByRole("textbox", { name: "Draft text" }), "Несохранённый ввод");
    en.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.cookie).toContain("NEXT_LOCALE=en");
    expect(screen.getByRole("group", { name: "Interface language" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Draft text" })).toHaveValue("Несохранённый ввод");
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
  });
});
