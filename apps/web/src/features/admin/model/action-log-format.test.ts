import type { AppRouter } from "@weeklyreport/api/infrastructure/trpc/trpc/trpc.router";
import { afterAll, beforeAll, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  formatTimestamp,
  matchingProcedureCodes,
  PROCEDURE_LABEL_KEYS,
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

// `formatTimestamp` renders in the viewer's zone, so the expected strings only
// hold with the zone pinned; each block restores the ambient TZ afterwards.
// `vi.stubEnv` restores an originally-unset TZ by deleting the key, which a
// plain save/reassign cannot do (`process.env` stringifies `undefined`).
// ICU separates the meridiem with a narrow no-break space; compare on plain spaces.
const plain = (value: string): string => value.replaceAll(/\s/g, " ");

function withTimeZone(timeZone: string): void {
  beforeAll(() => {
    vi.stubEnv("TZ", timeZone);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });
}

describe("formatTimestamp in UTC", () => {
  withTimeZone("UTC");

  it.each([
    ["2026-07-26T09:05:00.000Z", "Jul 26, 2026, 9:05 AM"],
    ["2026-01-02T23:45:00.000Z", "Jan 2, 2026, 11:45 PM"],
    ["2026-12-31T00:00:00.000Z", "Dec 31, 2026, 12:00 AM"],
    ["2026-03-09T00:07:00.000Z", "Mar 9, 2026, 12:07 AM"],
  ])("renders %s as %s", (input, expected) => {
    expect(plain(formatTimestamp(input))).toBe(expected);
  });
});

describe("formatTimestamp across a day boundary", () => {
  withTimeZone("America/New_York");

  it("rolls the local date back when the UTC instant is past midnight", () => {
    expect(plain(formatTimestamp("2026-12-31T00:00:00.000Z"))).toBe("Dec 30, 2026, 7:00 PM");
  });

  it("keeps a two-digit local hour past noon", () => {
    expect(plain(formatTimestamp("2026-01-02T23:45:00.000Z"))).toBe("Jan 2, 2026, 6:45 PM");
  });
});

describe("formatTimestamp on unusable input", () => {
  it.each([[""], ["not a date"], ["2026-13-45T99:99:99Z"]])(
    "renders %o as the hyphen sentinel",
    (input) => {
      expect(formatTimestamp(input)).toBe("-");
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
    ["admin.saveUser", "en", "Saved user"],
    ["leadForm.assistant", "ru", "Запрос к ИИ-помощнику"],
    ["period.publish", "en", "Published report"],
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
