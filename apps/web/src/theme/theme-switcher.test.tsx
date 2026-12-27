// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/provider";
import { THEME_COOKIE } from "./config";
import { ThemeProvider } from "./provider";
import { ThemeGroup } from "./theme-switcher";

function clearBrowserState(): void {
  document.cookie = `${THEME_COOKIE}=; max-age=0; path=/`;
  delete document.documentElement.dataset.theme;
}

function readThemeCookie(): string | undefined {
  const prefix = `${THEME_COOKIE}=`;
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return entry?.slice(prefix.length);
}

function mount(children: ReactNode, initialTheme: "system" | "light" | "dark" = "system") {
  return render(
    <I18nProvider initialLocale="ru">
      <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  clearBrowserState();
});

afterEach(() => {
  cleanup();
  clearBrowserState();
});

describe("ThemeGroup", () => {
  it("offers three labelled 44px choices and changes the cookie and html attribute at once", async () => {
    const user = userEvent.setup();
    mount(<ThemeGroup />);

    const group = screen.getByRole("group", { name: "Тема" });
    expect(group).toHaveClass("flex-wrap");
    const system = within(group).getByRole("button", { name: "Как в системе" });
    const light = within(group).getByRole("button", { name: "Светлая" });
    const dark = within(group).getByRole("button", { name: "Тёмная" });
    for (const button of [system, light, dark]) {
      expect(button).toHaveClass("min-h-11", "max-w-full", "[overflow-wrap:anywhere]");
      expect(button).not.toHaveAttribute("aria-label");
    }
    expect(system).toHaveAttribute("aria-pressed", "true");
    expect(system.querySelector("svg")).not.toBeNull();
    expect(dark).toHaveAttribute("aria-pressed", "false");
    expect(dark.querySelector("svg")).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();

    await user.click(dark);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readThemeCookie()).toBe("dark");
    expect(dark).toHaveAttribute("aria-pressed", "true");
    expect(dark.querySelector("svg")).not.toBeNull();
    expect(system).toHaveAttribute("aria-pressed", "false");

    await user.click(light);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(readThemeCookie()).toBe("light");

    await user.click(system);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readThemeCookie()).toBe("system");
  });
});

describe("button borders", () => {
  it("bounds outline buttons and theme controls with the field border measured at 3:1", () => {
    mount(
      <>
        <Button variant="outline">Outline</Button>
        <Button variant="destructive-outline">Delete</Button>
        <ThemeGroup />
      </>,
    );
    expect(screen.getByRole("button", { name: "Outline" })).toHaveClass("border-input");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("border-destructive");
    expect(screen.getByRole("button", { name: "Тёмная" })).toHaveClass(
      "border-[var(--color-input)]",
    );
  });
});

it("selects a theme from the keyboard and keeps focus on the pressed choice", async () => {
  const user = userEvent.setup();
  mount(<ThemeGroup />, "light");
  const dark = screen.getByRole("button", { name: "Тёмная" });
  dark.focus();
  await user.keyboard("{Enter}");
  expect(dark).toHaveFocus();
  expect(dark).toHaveAttribute("aria-pressed", "true");
  expect(readThemeCookie()).toBe("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  await user.tab({ shift: true });
  await user.keyboard(" ");
  expect(readThemeCookie()).toBe("light");
});
