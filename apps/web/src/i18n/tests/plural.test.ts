// @vitest-environment node

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import {
  assistantOmissionNote,
  recordOmissionNoticeText,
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

  it("keeps the hours of an expired reopen window on the line of their unit", () => {
    expect(messagesForLocale("ru").serverErrors.reopenExpired).toContain("{hours}\u00A0ч");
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

  it.each([
    [
      1,
      "Вернуть в черновик 1 отправленный раздел? Лид сможет снова его редактировать.",
      "Revoke 1 submitted section? The reporter will be able to edit it again.",
    ],
    [
      2,
      "Вернуть в черновик 2 отправленных раздела? Лиды смогут снова их редактировать.",
      "Revoke 2 submitted sections? Reporters will be able to edit them again.",
    ],
    [
      5,
      "Вернуть в черновик 5 отправленных разделов? Лиды смогут снова их редактировать.",
      "Revoke 5 submitted sections? Reporters will be able to edit them again.",
    ],
    [
      21,
      "Вернуть в черновик 21 отправленный раздел? Лид сможет снова его редактировать.",
      "Revoke 21 submitted sections? Reporters will be able to edit them again.",
    ],
  ] as const)("agrees every revoked section with %i", (count, ru, en) => {
    expect(ruTranslator("headDashboard.actions.revokeAllDialogDescription", { count })).toBe(ru);
    expect(enTranslator("headDashboard.actions.revokeAllDialogDescription", { count })).toBe(en);
  });

  it("agrees a fractional number of days left", () => {
    expect(ruTranslator("leadHeader.status.remainingDays", { count: 1.5 })).toBe(
      "осталось 1,5\u00A0дня",
    );
  });

  it.each([
    [1, "отправили 1\u00A0из\u00A01 лида", "1\u00A0of\u00A01 reporter submitted"],
    [5, "отправили 1\u00A0из\u00A05 лидов", "1\u00A0of\u00A05 reporters submitted"],
    [21, "отправили 1\u00A0из\u00A021 лида", "1\u00A0of\u00A021 reporters submitted"],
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
    [1, "лида", "1\u00A0of\u00A01 reporter submitted"],
    [5, "лидов", "1\u00A0of\u00A05 reporters submitted"],
    [21, "лида", "1\u00A0of\u00A021 reporters submitted"],
  ] as const)("agrees the noun in the printed submission line out of %i", (total, lead, en) => {
    const values = { submitted: 1, total };
    expect(ruTranslator("sitePrint.submissionSummary", values)).toBe(
      `Отправили отчёт: 1\u00A0из\u00A0${total} ${lead}`,
    );
    expect(enTranslator("sitePrint.submissionSummary", values)).toBe(en);
  });

  it.each([
    { risks: 1, decisions: 0, kinds: "1 незавершённый риск" },
    { risks: 2, decisions: 5, kinds: "2 незавершённых риска и 5 незавершённых решений" },
  ])(
    "names what search, the assistant and the report leave out: $kinds",
    ({ risks, decisions, kinds }) => {
      const summary = { risks, decisions, unknown: false };
      expect(searchOmissionNote(summary, "ru")).toBe(
        `Поиск не учитывает то, что ещё дописывается: ${kinds}.`,
      );
      expect(assistantOmissionNote(summary, "ru")).toBe(
        `Помощник не учитывает то, что ещё дописывается: ${kinds}.`,
      );
      expect(recordOmissionNoticeText(summary, "ru")).toBe(
        `Отчёт неполный. Ещё не всё дописано: ${kinds}.`,
      );
    },
  );

  it("formats Russian dates and numbers through the next-intl formatter", () => {
    expect(stageWord(1)).toContain("1 этап");
    expect(issueWord(22)).toBe("22 замечания");
  });

  it.each([
    { total: 21, lead: "лида", record: "записи", match: "совпадения" },
    { total: 22, lead: "лидов", record: "записей", match: "совпадений" },
    { total: 5, lead: "лидов", record: "записей", match: "совпадений" },
  ])("agrees the noun after «из» for $total", ({ total, lead, record, match }) => {
    expect(
      ruTranslator("adminPeriod.table.progressPending", { submitted: 3, total, pending: 2 }),
    ).toBe(`Отправили 3\u00A0из\u00A0${total} ${lead}, ожидают: 2`);
    expect(ruTranslator("headFeedback.page.scopeNote", { loaded: 10, total })).toBe(
      `Показаны последние 10\u00A0из\u00A0${total} ${record}. Поиск и фильтры применяются к загруженным записям.`,
    );
    expect(ruTranslator("leadShell.assistant.clarificationTruncated", { shown: 10, total })).toBe(
      `Показано 10\u00A0из\u00A0${total} ${match}. Уточните вопрос, чтобы сократить список.`,
    );
  });
});

it.each([
  [1, "у 1 продукта нет статуса", "1 product no status"],
  [2, "у 2 продуктов нет статуса", "2 products no status"],
  [5, "у 5 продуктов нет статуса", "5 products no status"],
  [21, "у 21 продукта нет статуса", "21 products no status"],
] as const)("says that %i products have no status", (count, ru, en) => {
  expect(ruTranslator("headDashboard.trends.summaryFirstNoStatus", { count })).toBe(ru);
  expect(enTranslator("headDashboard.trends.summaryFirstNoStatus", { count })).toBe(en);
});

// Each row lists the words after the number for 1, 2, 5 and 21.
const COUNTED = [1, 2, 5, 21] as const;
type Forms = readonly [string, string, string, string];
const GENITIVE_CHARACTERS: Forms = ["символа", "символов", "символов", "символа"];
// The other arguments these messages take; the row overrides the one it counts.
const OTHER_VALUES = {
  atRisk: 0,
  count: 3,
  label: "Поле",
  loaded: 10,
  missing: 0,
  on: 4,
  pending: 2,
  shown: 10,
  submitted: 3,
  total: 9,
};

describe("Russian agreement with 1, 2, 5 and 21", () => {
  it.each<[string, string, Forms]>([
    [
      "adminCore.products.leadProductOvercap",
      "max",
      ["продукт", "продукта", "продуктов", "продукт"],
    ],
    ["adminOrg.identity.shortNameHint", "max", GENITIVE_CHARACTERS],
    ["adminOrg.identity.fullNameHint", "max", GENITIVE_CHARACTERS],
    ["headReports.viewer.showingLatest", "count", ["период", "периода", "периодов", "период"]],
    ["leadErrors.validation.tooLong", "max", GENITIVE_CHARACTERS],
    ["leadErrors.validation.pauseTooLong", "max", GENITIVE_CHARACTERS],
    ["leadErrors.comments.tooLong", "max", GENITIVE_CHARACTERS],
    ["leadErrors.verdict.requestChangesOverLimit", "max", GENITIVE_CHARACTERS],
    ["leadOverview.ed.dt", "limit", GENITIVE_CHARACTERS],
    ["leadOverview.ed.nt", "limit", GENITIVE_CHARACTERS],
    ["leadOverview.dr.tl", "limit", GENITIVE_CHARACTERS],
    ["leadRecords.shared.forms.charCount", "limit", GENITIVE_CHARACTERS],
    ["leadRecords.shared.forms.reopenNoteLabel", "max", GENITIVE_CHARACTERS],
    ["leadRecords.review.comments.upTo", "max", GENITIVE_CHARACTERS],
    [
      "leadOverview.hl.s",
      "blocked",
      ["заблокирован", "заблокировано", "заблокировано", "заблокирован"],
    ],
    ["leadHeader.status.remainingDays", "count", ["день", "дня", "дней", "день"]],
    ["adminPeriod.table.progressPending", "total", ["лида", "лидов", "лидов", "лида"]],
    ["headFeedback.page.scopeNote", "total", ["записи", "записей", "записей", "записи"]],
    [
      "leadShell.assistant.clarificationTruncated",
      "total",
      ["совпадения", "совпадений", "совпадений", "совпадения"],
    ],
  ])("agrees %s by %s", (key, name, forms) => {
    for (const [index, count] of COUNTED.entries()) {
      const text = ruTranslator(key as Parameters<typeof ruTranslator>[0], {
        ...OTHER_VALUES,
        [name]: count,
      });
      expect(text.replaceAll("\u00A0", " ")).toContain(`${count} ${forms[index] ?? ""}`);
    }
  });
});
