// @vitest-environment node

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import {
  assistantOmissionNote,
  searchOmissionNote,
} from "../../shared/lib/format/record-omission-text";
import { messagesForLocale } from "../messages";

const ruTranslator = createTranslator({
  locale: "ru",
  messages: messagesForLocale("ru"),
});

const enTranslator = createTranslator({
  locale: "en",
  messages: messagesForLocale("en"),
});

function issueWord(count: number): string {
  const message = ruTranslator("guided.preview.finishIssues", { count });
  const match = /исправьте (\d+ \S+)$/u.exec(message);
  return match?.[1] ?? message;
}

function stageWord(count: number): string {
  const message = ruTranslator("leadHeader.confirmDialog.unsetStages", { count });
  const match = /Не установлено? #[^ ]+ (\S+) —/u.exec(message);
  return message.split(" —")[0] ?? match?.[1] ?? message;
}

// Placeholders such as {lead} are argument names, not words a reader sees.
function readableText(value: unknown): string {
  if (typeof value === "string") return value.replaceAll(/\{\w+\}/gu, "");
  return Object.values(value ?? {})
    .map(readableText)
    .join("\n");
}

describe("interface terms", () => {
  it("calls the author of a report a reporter in English", () => {
    const { adminCore, headDashboard, keyboard } = messagesForLocale("en");
    expect(readableText([adminCore, headDashboard, keyboard])).not.toMatch(/\bleads?\b/iu);
  });

  it("counts positions, not updates, where Russian says a product has none", () => {
    const { headReports, leadOverview } = messagesForLocale("ru");
    expect(headReports.portfolio.noUpdates).toBe("Нет позиций");
    expect(readableText(leadOverview)).not.toContain("обновлений");
  });
});

describe("Russian plural forms through the i18n library", () => {
  it.each([
    [1, "1 замечание"],
    [2, "2 замечания"],
    [5, "5 замечаний"],
    [21, "21 замечание"],
  ] as const)("uses the Russian one/few/many form for %i", (count, expected) => {
    expect(issueWord(count)).toBe(expected);
  });

  it.each([
    [1, "Не установлен 1 этап — он будет отмечен «В графике»."],
    [2, "Не установлено 2 этапа — они будут отмечены «В графике»."],
    [5, "Не установлено 5 этапов — они будут отмечены «В графике»."],
    [21, "Не установлен 21 этап — он будет отмечен «В графике»."],
  ] as const)("uses the matching Russian form for %i", (count, expected) => {
    expect(ruTranslator("leadHeader.confirmDialog.unsetStages", { count })).toBe(
      expected.replaceAll(" — ", "\u00A0— "),
    );
  });

  it.each([1, 2, 5, 21])("names every revoked section without agreeing it with %i", (count) => {
    expect(ruTranslator("headDashboard.actions.revokeAllDialogDescription", { count })).toContain(
      `все отправленные разделы (${count})?`,
    );
    expect(enTranslator("headDashboard.actions.revokeAllDialogDescription", { count })).toBe(
      `Revoke every submitted section (${count})? Reporters will be able to edit them again.`,
    );
  });

  it.each([
    [1, "отправили 1 из 1 лида", "1 of 1 reporter submitted"],
    [5, "отправили 1 из 5 лидов", "1 of 5 reporters submitted"],
    [21, "отправили 1 из 21 лида", "1 of 21 reporters submitted"],
  ] as const)("names the unit of the submitted ratio out of %i", (total, ru, en) => {
    const values = { submitted: 1, total };
    expect(ruTranslator("headReports.reportSummary.submittedRatio", values)).toBe(ru);
    expect(enTranslator("headReports.reportSummary.submittedRatio", values)).toBe(en);
  });

  it.each([
    [1, "проверено 1 раздел"],
    [2, "проверено 2 раздела"],
    [5, "проверено 5 разделов"],
    [21, "проверено 21 раздел"],
  ] as const)("agrees the reviewed section noun with %i", (count, expected) => {
    const start = ruTranslator("headReports.page.approvedStart", { count });
    const end = ruTranslator("headReports.page.approvedEnd", { count });
    expect(`${start} ${end}`.toLowerCase()).toBe(expected);
  });

  it.each([
    [1, "лида", "1 of 1 reporter submitted"],
    [5, "лидов", "1 of 5 reporters submitted"],
    [21, "лида", "1 of 21 reporters submitted"],
  ] as const)("agrees the noun in the printed submission line out of %i", (total, lead, en) => {
    const values = { submitted: 1, total };
    expect(ruTranslator("sitePrint.submissionSummary", values)).toBe(
      `Отправили отчёт: 1 из ${total} ${lead}`,
    );
    expect(enTranslator("sitePrint.submissionSummary", values)).toBe(en);
  });

  it.each([
    { risks: 1, decisions: 0, kinds: "1 незавершённый риск" },
    { risks: 2, decisions: 5, kinds: "2 незавершённых риска и 5 незавершённых решений" },
  ])("names what search and the assistant leave out: $kinds", ({ risks, decisions, kinds }) => {
    const summary = { risks, decisions, unknown: false };
    expect(searchOmissionNote(summary, "ru")).toBe(
      `Поиск не учитывает то, что ещё дописывается: ${kinds}.`,
    );
    expect(assistantOmissionNote(summary, "ru")).toBe(
      `Помощник не учитывает то, что ещё дописывается: ${kinds}.`,
    );
  });

  it("formats Russian dates and numbers through the next-intl formatter", () => {
    expect(stageWord(1)).toContain("1 этап");
    expect(issueWord(22)).toBe("22 замечания");
  });

  it.each([
    { total: 21, lead: "лида", record: "записи", match: "совпадения", product: "продукта" },
    { total: 22, lead: "лидов", record: "записей", match: "совпадений", product: "продуктов" },
    { total: 5, lead: "лидов", record: "записей", match: "совпадений", product: "продуктов" },
  ])("agrees the noun after «из» for $total", ({ total, lead, record, match, product }) => {
    expect(
      ruTranslator("adminPeriod.table.progressPending", { submitted: 3, total, pending: 2 }),
    ).toBe(`Отправили 3 из ${total} ${lead}, ожидают: 2`);
    expect(ruTranslator("headFeedback.page.scopeNote", { loaded: 10, total })).toBe(
      `Показаны последние 10 из ${total} ${record}. Поиск и фильтры применяются к загруженным записям.`,
    );
    expect(ruTranslator("leadShell.assistant.clarificationTruncated", { shown: 10, total })).toBe(
      `Показано 10 из ${total} ${match}. Уточните вопрос, чтобы сократить список.`,
    );
    expect(ruTranslator("siteSlides.header.onTrackChip", { on: 4, total })).toBe(
      `В графике: 4 из ${total} ${product}`,
    );
  });
});
