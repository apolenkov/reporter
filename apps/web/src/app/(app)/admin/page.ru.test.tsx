// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";

vi.mock("../../../features/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../../features/admin")>("../../../features/admin");
  return {
    ...actual,
    AdminPanel: () => <div data-testid="admin-panel" />,
    AdminTabsMobileSelect: () => null,
    JobsTabLabel: () => <span>Ошибки задач</span>,
  };
});
vi.mock("../../../features/review/ui/reopen-tab-label", () => ({
  ReopenTabLabel: () => <span>{"Запросы на\u00A0возврат"}</span>,
}));

import AdminPage from "./page";

afterEach(() => {
  cleanup();
});

describe("AdminPage — Russian and English chrome", () => {
  it("renders Russian heading, navigation label, and tab names when locale is ru", async () => {
    const page = await AdminPage({ searchParams: Promise.resolve({ tab: "users" }) });
    render(<I18nProvider initialLocale="ru">{page}</I18nProvider>);

    const title = screen.getByRole("heading", { name: "Администрирование" });
    expect(title).toHaveClass("max-sm:sr-only");
    expect(title.querySelector(".whole-word")).toHaveTextContent("Администрирование");
    expect(
      screen.getByRole("navigation", { name: "Вкладки администрирования" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Люди и каталог" })).getAllByRole("link"),
    ).toHaveLength(3);
    expect(screen.getByRole("group", { name: "Отчётность" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Система" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Пользователи" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Группы" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Объекты отчёта" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Направления" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Периоды" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Напоминания" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Действия" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ИИ" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Настройки" })).toBeInTheDocument();
  });

  it("renders English heading and tab names when locale is en", async () => {
    const page = await AdminPage({ searchParams: Promise.resolve({ tab: "users" }) });
    render(<I18nProvider initialLocale="en">{page}</I18nProvider>);

    expect(screen.getByRole("heading", { name: "Admin Panel" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Admin tabs" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Report objects" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
  });
});
