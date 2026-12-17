// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { type FeedbackCardItem, FeedbackRecordCard } from "../feedback-record-card";

const ITEM: FeedbackCardItem = {
  id: "fb-1",
  type: "bug",
  status: "open",
  url: "/head/dashboard",
  message: "Текст сообщения пользователя",
  authorName: "Иван Петров",
  authorUserId: "user-1",
  createdAt: new Date("2026-04-20T12:00:00.000Z"),
  updatedAt: new Date("2026-04-20T12:00:00.000Z"),
  viewport: "1440x900",
  annotations: [],
  source: "legacy",
  capabilities: {
    triage: true,
    editOriginal: true,
    reply: true,
    dismiss: true,
    delete: true,
  },
  thread: [],
  agentationContext: null,
};

describe("ProductFeedback Russian locale", () => {
  it("renders feedback card, controls, and details in Russian", async () => {
    const user = userEvent.setup();

    render(
      <I18nProvider initialLocale="ru">
        <FeedbackRecordCard
          item={ITEM}
          onChangeStatus={vi.fn()}
          onEdit={vi.fn()}
          onReply={vi.fn()}
          onDismiss={vi.fn()}
          onDelete={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Ошибка")).toBeInTheDocument();
    expect(screen.getByText("Старая форма")).toBeInTheDocument();
    expect(screen.getByLabelText("Статус обратной связи от Иван Петров")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Изменить" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ответить" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отклонить" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Удалить" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Подробнее" }));
    expect(screen.getByText("Обсуждение")).toBeInTheDocument();
    expect(screen.getByText("Ответов пока нет.")).toBeInTheDocument();
  });
});
