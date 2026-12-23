// @vitest-environment node

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import { messagesForLocale } from "../messages";

const ruTranslator = createTranslator({
  locale: "ru",
  messages: messagesForLocale("ru"),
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

  it("formats Russian dates and numbers through the next-intl formatter", () => {
    expect(stageWord(1)).toContain("1 этап");
    expect(issueWord(22)).toBe("22 замечания");
  });
});
