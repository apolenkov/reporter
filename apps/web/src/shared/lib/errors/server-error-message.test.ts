import { describe, expect, it } from "vitest";

import { localizeServerMessage, translateKnownServerMessage } from "./server-error-message";

const NOT_FOUND = "Данные не найдены. Возможно, ссылка устарела.";

describe("localizeServerMessage", () => {
  it.each([
    [
      "Another period is already reopened. Publish it before reopening another.",
      "Другой период уже открыт заново. Опубликуйте его, прежде чем открывать следующий.",
    ],
    [
      "A period already exists for these dates: 2026-05-04…2026-05-10.",
      "Период на эти даты уже есть: 04.05–10.05.",
    ],
    [
      "Cannot revoke a submission from a non-editable period.",
      "Нельзя вернуть раздел в черновик: период сейчас нельзя менять.",
    ],
    [
      "Cannot revoke submissions from a non-editable period.",
      "Нельзя вернуть раздел в черновик: период сейчас нельзя менять.",
    ],
    [
      "This is the last active administrator. Make another user an active administrator first.",
      "Это последний активный администратор. Сначала назначьте другого активного администратора.",
    ],
    [
      "Reopen window expired (48h after publication).",
      "Окно повторного открытия истекло: прошло 48 ч после публикации.",
    ],
    [
      "Reopening published periods is disabled in Settings (allowReopenAfterPublish=false).",
      "Повторное открытие опубликованных периодов отключено в настройках.",
    ],
    [
      "Detach all leads before moving the activity to another group.",
      "Открепите всех лидов, прежде чем переносить направление в другую группу.",
    ],
    [
      "A reporting group is required for lead, head, and admin users.",
      "Лидам, руководителям и администраторам нужна рабочая группа.",
    ],
    [
      "Restore cancelled plans before replacing this section.",
      "Восстановите отменённые планы, прежде чем заменять этот раздел.",
    ],
    [
      "Product is already attached to Beta. Detach it there before attaching it to another group.",
      "Продукт уже привязан к группе Beta. Открепите его там, прежде чем привязывать к другой.",
    ],
    [
      "This section is locked while its review is open.",
      "Раздел заблокирован, пока идёт его проверка.",
    ],
  ])("translates a known refusal: %s", (message, expected) => {
    expect(localizeServerMessage(message, { trpcCode: "BAD_REQUEST", httpStatus: 400 }, "ru")).toBe(
      expected,
    );
  });

  it("keeps a Russian group name but translates the English sentence around it", () => {
    expect(
      localizeServerMessage(
        "Product is already attached to Отдел продаж. Detach it there before attaching it to another group.",
        { trpcCode: "CONFLICT", httpStatus: 409 },
        "ru",
      ),
    ).toBe(
      "Продукт уже привязан к группе Отдел продаж. Открепите его там, прежде чем привязывать к другой.",
    );
  });

  it("does not treat Cyrillic anywhere in an unknown message as already translated", () => {
    const message = "New server sentence about продукт";
    expect(localizeServerMessage(message, { trpcCode: "BAD_REQUEST", httpStatus: 400 }, "ru")).toBe(
      "Действие отклонено.",
    );
  });

  it.each([
    ["FORBIDDEN", 403],
    ["CONFLICT", 409],
    ["BAD_REQUEST", 400],
  ])("uses the neutral refusal for an unknown %s text", (trpcCode, httpStatus) => {
    const message = localizeServerMessage("Unknown server detail", { trpcCode, httpStatus }, "ru");
    expect(message).toBe("Действие отклонено.");
    expect(message).not.toMatch(/прав|Обновите|Проверьте/u);
  });

  it("keeps the translation in English when the reader chose English", () => {
    expect(
      localizeServerMessage(
        "Cannot revoke a submission from a non-editable period.",
        { trpcCode: "BAD_REQUEST", httpStatus: 400 },
        "en",
      ),
    ).toBe("Cannot revoke a submission from a non-editable period.");
  });

  it("returns null for an unknown message so mutation errors can name the action", () => {
    expect(translateKnownServerMessage("Unknown server detail", "ru")).toBeNull();
  });

  it.each([
    [
      "Confirm carried Current Week items before submitting.",
      "Подтвердите перенесённые позиции текущей недели перед отправкой.",
    ],
    [
      "Activity is not attached to you for this section. Contact an admin to change activity attachments.",
      "Направление не прикреплено к вам в этом разделе. Попросите администратора изменить привязку направлений.",
    ],
    [
      "The period changed while it was being edited. Reload and try again.",
      "Период уже изменился. Обновите страницу и повторите.",
    ],
    [
      "This section changed. Reload it before resolving the plan.",
      "Раздел изменили в другом месте. Обновите страницу и повторите.",
    ],
    [
      "This record is part of the published report. Mark it done or carry it forward — it cannot be deleted.",
      "Записи опубликованного отчёта защищены: их нельзя удалить или заменить.",
    ],
    [
      "This decision is part of the published report, so its Impact cannot be left empty. Restore the Impact or enter a new one.",
      "Это решение уже опубликовано. Восстановите влияние или укажите новое.",
    ],
    ["The prior plan is not available.", NOT_FOUND],
    ["The report section is not available.", NOT_FOUND],
    ["Reopen request not found.", NOT_FOUND],
    ["Comment target not found.", NOT_FOUND],
    ["AI provider configuration was not found", NOT_FOUND],
    ["AI prompt revision was not found", NOT_FOUND],
    [
      "Reminder execution 7 has conflicting terminal states.",
      "Восстановление конфликтует с существующей записью. Устраните конфликт и повторите.",
    ],
  ])("names the reason of a refusal: %s", (message, expected) => {
    expect(translateKnownServerMessage(message, "ru")).toBe(expected);
  });

  it.each([
    "User",
    "Project",
    "Report",
    "Reporting group",
    "Report section",
    "PDF export job",
    "Project activity",
    "Reminder policy",
    "Section",
  ])("reads a missing %s with and without the final period", (entity) => {
    for (const ending of ["", ".", ". Refresh and retry."]) {
      const message = `${entity} 7 was not found${ending}`;
      expect(translateKnownServerMessage(message, "ru")).toBe(NOT_FOUND);
    }
  });
});
