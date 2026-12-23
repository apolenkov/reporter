// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("../../../shared/lib/runtime/web-env", () => ({
  webEnv: { productFeedback: () => true },
}));
vi.mock("../../../shared/lib/auth/session-provider", () => ({
  useSession: () => ({ user: { id: "u1", role: "head", name: "Руководитель" } }),
}));
vi.mock("../../../features/product-feedback/model/use-product-feedback-inbox", () => ({
  useProductFeedbackInbox: () => ({
    items: [],
    loadedCount: 0,
    total: 0,
    hasMore: false,
    search: "",
    setSearch: vi.fn(),
    status: "all",
    setStatus: vi.fn(),
    type: "all",
    setType: vi.fn(),
    view: "empty",
    refresh: vi.fn(),
    changeStatus: vi.fn(),
    editOriginal: vi.fn(),
    reply: vi.fn(),
    dismiss: vi.fn(),
    deleteFeedback: vi.fn(),
  }),
}));

import FeedbackPage from "./page";

describe("Feedback route Russian locale", () => {
  it("renders /feedback page heading, filters, and empty state in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <FeedbackPage />
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Обратная связь" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Сообщение или автор")).toBeInTheDocument();
    expect(screen.getByText("Все статусы")).toBeInTheDocument();
    expect(screen.getByText("Все типы")).toBeInTheDocument();
    expect(screen.getByText("Отзывов пока нет")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Отмечайте элементы на странице с помощью инструмента аннотаций — запись появится здесь.",
      ),
    ).toBeInTheDocument();
  });
});
