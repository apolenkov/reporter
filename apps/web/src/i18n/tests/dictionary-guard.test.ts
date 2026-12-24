// @vitest-environment node

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  DICTIONARY_MAX_BYTES,
  type DictionaryArea,
  flattenMessages,
  icuArguments,
  validateDictionaryAreas,
} from "../dictionary-guard";

const MESSAGES_ROOT = path.resolve(import.meta.dirname, "../messages");
const LOCALES = ["ru", "en"] as const;

function readAreas(): readonly DictionaryArea[] {
  const ruDir = path.join(MESSAGES_ROOT, "ru");
  const enDir = path.join(MESSAGES_ROOT, "en");
  const ruFiles = readdirSync(ruDir)
    .filter((file) => file.endsWith(".json"))
    .sort();
  const enFiles = readdirSync(enDir)
    .filter((file) => file.endsWith(".json"))
    .sort();
  expect(enFiles).toEqual(ruFiles);
  return ruFiles.map((file) => {
    const ruPath = path.join(ruDir, file);
    const enPath = path.join(enDir, file);
    return {
      area: file.slice(0, -".json".length),
      ru: JSON.parse(readFileSync(ruPath, "utf8")) as unknown,
      en: JSON.parse(readFileSync(enPath, "utf8")) as unknown,
      ruBytes: statSync(ruPath).size,
      enBytes: statSync(enPath).size,
    };
  });
}

describe("dictionary guards", () => {
  it("keeps every area file below 20,000 bytes with matching keys, placeholders and no empty strings", () => {
    const areas = readAreas();
    expect(areas.length).toBeGreaterThan(0);
    expect(DICTIONARY_MAX_BYTES).toBe(20_000);
    for (const locale of LOCALES) {
      const localeDir = path.join(MESSAGES_ROOT, locale);
      for (const file of readdirSync(localeDir).filter((name) => name.endsWith(".json"))) {
        expect(statSync(path.join(localeDir, file)).size).toBeLessThan(DICTIONARY_MAX_BYTES);
      }
    }
    expect(validateDictionaryAreas(areas)).toEqual([]);
  });

  it("ties every Russian dash to the word before it with a non-breaking space", () => {
    const loose = readAreas().flatMap(({ area, ru }) =>
      [...flattenMessages(ru)]
        .filter(([, value]) => /[^\S\u00A0]—/u.test(value))
        .map(([key]) => `ru/${area}.json ${key}`),
    );
    expect(loose).toEqual([]);
  });

  it("detects each kind of corruption in a synthetic dictionary pair", () => {
    const clean: DictionaryArea = {
      area: "sample",
      ru: {
        title: "Отчёт {count}",
        count: "{count, plural, one {# риск у {name}} other {# рисков у {name}}}",
        kind: "{kind, select, risk {Риск: {owner}} other {Иное}}",
      },
      en: {
        title: "Report {count}",
        count: "{count, plural, one {# risk for {name}} other {# risks for {name}}}",
        kind: "{kind, select, risk {Risk: {owner}} other {Other}}",
      },
      ruBytes: 100,
      enBytes: 100,
    };
    expect(validateDictionaryAreas([clean])).toEqual([]);
    const missingInEn = validateDictionaryAreas([{ ...clean, en: { title: "Report {count}" } }]);
    expect(missingInEn.some((error) => error.includes("missing key count"))).toBe(true);
    const placeholder = validateDictionaryAreas([
      {
        ...clean,
        en: {
          title: "Report",
          count: "{count, plural, one {# risk for {name}} other {# risks for {name}}}",
          kind: "{kind, select, risk {Risk: {owner}} other {Other}}",
        },
      },
    ]);
    expect(placeholder.some((error) => error.includes("placeholder mismatch"))).toBe(true);
    const nestedPlural = validateDictionaryAreas([
      {
        ...clean,
        en: {
          ...(clean.en as Record<string, string>),
          count: "{count, plural, one {# risk} other {# risks}}",
        },
      },
    ]);
    expect(
      nestedPlural.some((error) => error.includes("placeholder mismatch for sample.count")),
    ).toBe(true);
    const nestedSelect = validateDictionaryAreas([
      {
        ...clean,
        ru: {
          ...(clean.ru as Record<string, string>),
          kind: "{kind, select, risk {Риск: {owner} для {extra}} other {Иное}}",
        },
      },
    ]);
    expect(
      nestedSelect.some((error) => error.includes("placeholder mismatch for sample.kind")),
    ).toBe(true);
    const empty = validateDictionaryAreas([{ ...clean, ru: { title: " ", count: "" } }]);
    expect(empty.some((error) => error.includes("is empty"))).toBe(true);
    const atLimit = validateDictionaryAreas([{ ...clean, ruBytes: 19_999 }]);
    expect(atLimit).toEqual([]);
    const exactLimit = validateDictionaryAreas([{ ...clean, ruBytes: 20_000 }]);
    expect(exactLimit.some((error) => error.includes("must be < 20,000 bytes"))).toBe(true);
    const oldLimitHole = validateDictionaryAreas([{ ...clean, enBytes: 20_479 }]);
    expect(oldLimitHole.some((error) => error.includes("must be < 20,000 bytes"))).toBe(true);
  });

  it("keeps the owner's Russian terminology corrections and no technical words in display copy", () => {
    for (const area of readAreas()) {
      for (const [key, value] of flattenMessages(area.ru)) {
        expect(value, `${area.area}.${key}`).not.toMatch(
          /предпросмотр|вердикт|единиц[аы]? отчёт/iu,
        );
        expect(value, `${area.area}.${key}`).not.toMatch(/тост|workflowStatus/iu);
      }
    }
  });

  it("names the period in every reopen button and reopen confirmation", () => {
    // A button that only says "Reopen" hides what opens again; the agreed word
    // pairs the verb with the period (finding 22-T-13).
    const offenders = readAreas().flatMap(({ area, ru, en }) =>
      [...flattenMessages(ru), ...flattenMessages(en)]
        .filter(
          ([key, value]) =>
            /reopen(?:Button|Label|Confirm)$/u.test(key) && !/период|period/iu.test(value),
        )
        .map(([key]) => `${area}.${key}`),
    );
    expect(offenders).toEqual([]);
  });

  it("extracts top-level and nested ICU arguments without branch selector words", () => {
    expect(icuArguments("{count, plural, one {# item} other {# items}}")).toEqual(
      new Set(["count"]),
    );
    expect(
      icuArguments("{count, plural, one {# item for {name}} other {{actor} has # items}}"),
    ).toEqual(new Set(["count", "name", "actor"]));
    expect(icuArguments("{kind, select, risk {{owner}: {amount, number}} other {none}}")).toEqual(
      new Set(["kind", "owner", "amount"]),
    );
    expect(icuArguments("{count, plural, one {item} other {items}}")).toEqual(new Set(["count"]));
    expect(flattenMessages({ a: { b: "x" } }).get("a.b")).toBe("x");
  });
});
