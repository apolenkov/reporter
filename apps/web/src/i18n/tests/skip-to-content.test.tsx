// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { LocaleSwitcher } from "../locale-switcher";
import { I18nProvider } from "../provider";
import { SkipToContentLink } from "../skip-to-content-link";

afterEach(() => {
  cleanup();
  document.cookie = "NEXT_LOCALE=; max-age=0; path=/";
  document.documentElement.lang = "";
});

describe("SkipToContentLink", () => {
  it("renders inside the provider and retranslates when the language switches", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider initialLocale="ru">
        <SkipToContentLink />
        <LocaleSwitcher />
      </I18nProvider>,
    );
    const link = screen.getByRole("link", { name: "Перейти к содержимому" });
    expect(link).toHaveAttribute("href", "#main-content");

    await user.click(screen.getByRole("button", { name: "English" }));

    expect(screen.getByRole("link", { name: "Skip to content" })).toBe(link);
    expect(link).toHaveAttribute("href", "#main-content");
  });
});
