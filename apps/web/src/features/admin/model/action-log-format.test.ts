import type { AppRouter } from "@weeklyreport/api/infrastructure/trpc/trpc/trpc.router";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  formatTimestamp,
  matchingProcedureCodes,
  type PROCEDURE_LABEL_KEYS,
  procedureLabel,
  reasonLabel,
  shortId,
  statusLabel,
  truncate,
} from "./action-log-format";

type RouterMutationPaths<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends { readonly _def: { readonly type: infer TType } }
    ? TType extends "mutation"
      ? `${Prefix}${K}`
      : never
    : T[K] extends object
      ? RouterMutationPaths<T[K], `${Prefix}${K}.`>
      : never;
}[keyof T & string];

type ApiMutationProcedure = RouterMutationPaths<AppRouter["_def"]["procedures"]>;

// `formatTimestamp` renders on the given organization clock, so the host zone
// never changes the expected text. ICU separates the meridiem with a narrow
// no-break space; compare on plain spaces.
const plain = (value: string): string => value.replaceAll(/\s/g, " ");

describe("formatTimestamp on the organization clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T09:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each([
    ["2026-07-26T09:05:00.000Z", "en", "Sun, Jul 26, 12:05 PM MSK"],
    ["2026-01-02T23:45:00.000Z", "en", "Sat, Jan 3, 2:45 AM MSK"],
    ["2026-12-23T06:59:00.000Z", "ru", "ср, 23 дек., 09:59 МСК"],
    ["2026-03-09T00:07:00.000Z", "en", "Mon, Mar 9, 3:07 AM MSK"],
  ])("renders %s in %s as %s", (input, locale, expected) => {
    vi.stubEnv("TZ", "America/New_York");
    expect(plain(formatTimestamp(input, locale as "en" | "ru", "Europe/Moscow"))).toBe(expected);
  });

  it("changes the day at the organization midnight rather than the host or UTC day", () => {
    vi.stubEnv("TZ", "America/New_York");

    expect(plain(formatTimestamp("2026-12-23T22:30:00.000Z", "en", "Europe/Moscow"))).toBe(
      "Thu, Dec 24, 1:30 AM MSK",
    );
    expect(plain(formatTimestamp("2026-12-23T22:30:00.000Z", "en", "UTC"))).toBe(
      "Wed, Dec 23, 10:30 PM UTC",
    );
  });

  it("shows the year for an older record and for a new year on the organization clock", () => {
    expect(plain(formatTimestamp("2025-03-05T06:59:00.000Z", "ru", "Europe/Moscow"))).toBe(
      "ср, 5 мар. 2025 г., 09:59 МСК",
    );
    expect(plain(formatTimestamp("2026-12-31T22:30:00.000Z", "ru", "Europe/Moscow"))).toBe(
      "пт, 1 янв. 2027 г., 01:30 МСК",
    );
  });
});

describe("formatTimestamp on unusable input", () => {
  it.each([[""], ["not a date"], ["2026-13-45T99:99:99Z"]])(
    "renders %o as the hyphen sentinel",
    (input) => {
      expect(formatTimestamp(input, "en", "Europe/Moscow")).toBe("-");
    },
  );
});

describe("statusLabel", () => {
  it("maps both durable statuses", () => {
    expect(statusLabel("success")).toBe("OK");
    expect(statusLabel("fail")).toBe("Error");
  });
});

describe("procedureLabel", () => {
  it.each([
    ["admin.saveUser", "ru", "Сохранён пользователь"],
    ["projectActivity.create", "ru", "Создано направление"],
    ["admin.saveUser", "en", "Saved user"],
    ["leadForm.assistant", "ru", "Запрос к ИИ-помощнику"],
    ["period.publish", "en", "Published report"],
    ["admin.removePolicy", "en", "Deleted reminder rule"],
    ["admin.jobs.removeFailed", "en", "Deleted failed job"],
  ] as const)("renders %s in %s as %s", (procedure, locale, expected) => {
    expect(procedureLabel(procedure, locale)).toBe(expected);
  });

  it("falls back to a generic label for an unknown procedure", () => {
    expect(procedureLabel("unknown.procedure", "ru")).toBe("Действие в системе");
    expect(procedureLabel("unknown.procedure", "en")).toBe("System action");
  });

  it("matches operation codes by their visible labels", () => {
    expect(matchingProcedureCodes("Saved user", "en")).toContain("admin.saveUser");
    expect(matchingProcedureCodes("Сохранён пользователь", "ru")).toContain("admin.saveUser");
    expect(matchingProcedureCodes(" ".repeat(3), "en")).toEqual([]);
  });
});

describe("router mutation dictionary", () => {
  it("has a label for every API router mutation and no stale code", () => {
    expectTypeOf<keyof typeof PROCEDURE_LABEL_KEYS>().toEqualTypeOf<ApiMutationProcedure>();
  });

  it("names the background returned-section email action in both languages", () => {
    expect(procedureLabel("review.returnedSectionEmail", "ru")).toBe(
      "Письмо лиду о возврате раздела",
    );
    expect(procedureLabel("review.returnedSectionEmail", "en")).toBe(
      "Returned-section email to reporter",
    );
    expect(matchingProcedureCodes("возврате раздела", "ru")).toContain(
      "review.returnedSectionEmail",
    );
  });
});

describe("reasonLabel", () => {
  it.each([
    ["BAD_REQUEST", "ru", "Неверные данные"],
    ["BAD_REQUEST", "en", "Invalid data"],
    ["TOO_MANY_REQUESTS", "ru", "Слишком много запросов"],
    ["CONFLICT", "en", "Data conflict"],
  ] as const)("renders %s in %s as %s", (reason, locale, expected) => {
    expect(reasonLabel(reason, locale)).toBe(expected);
  });

  it("falls back to a generic label for an unknown reason code", () => {
    expect(reasonLabel("SOMETHING_NEW", "ru")).toBe("Ошибка выполнения");
    expect(reasonLabel("SOMETHING_NEW", "en")).toBe("Operation failed");
  });
});

describe("truncate", () => {
  it.each([
    { value: "short", max: 80, expected: "short" },
    { value: "emoji 😀 inside", max: 80, expected: "emoji 😀 inside" },
    {
      value: "x".repeat(81),
      max: 80,
      expected: `${"x".repeat(79)}…`,
    },
    // An emoji straddling the cutoff must not leave a lone surrogate half.
    {
      value: `${"x".repeat(78)}😀y`,
      max: 80,
      expected: `${"x".repeat(78)}…`,
    },
    // A combining mark stays glued to its base letter across the boundary.
    {
      value: `${"x".repeat(77)}e\u0301zz`,
      max: 80,
      expected: `${"x".repeat(77)}e\u0301…`,
    },
    // A ZWJ sequence is one grapheme even though it spans many code units.
    {
      value: `${"x".repeat(75)}👨‍👩‍👧z`,
      max: 80,
      expected: `${"x".repeat(75)}…`,
    },
  ])("truncates %j to %j", ({ value, max, expected }) => {
    const result = truncate(value, max);
    expect(result).toBe(expected);
    expect(result.isWellFormed()).toBe(true);
  });
});

describe("shortId", () => {
  it("keeps short ids whole and shows the distinctive tail of long ones", () => {
    expect(shortId("singleton")).toBe("singleton");
    expect(shortId("a-short-id-01234")).toBe("a-short-id-01234");
    expect(shortId("a0000000-0000-4000-8000-000000000401")).toBe("…00000401");
  });
});
