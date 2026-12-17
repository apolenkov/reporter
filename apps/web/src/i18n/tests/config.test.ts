// @vitest-environment node

import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "../config";
import { messagesByLocale } from "../messages";

describe("interface language resolution", () => {
  it("defaults to Russian for a missing cookie", () => {
    expect(DEFAULT_LOCALE).toBe("ru");
    expect(resolveLocale(undefined)).toBe("ru");
    expect(resolveLocale(null)).toBe("ru");
    expect(resolveLocale("")).toBe("ru");
  });

  it("ignores unknown cookie values and falls back to Russian without throwing", () => {
    expect(resolveLocale("de")).toBe("ru");
    expect(resolveLocale("EN-us")).toBe("ru");
    expect(resolveLocale("ru-RU")).toBe("ru");
  });

  it("accepts the explicit English cookie and uses the NEXT_LOCALE cookie name", () => {
    expect(LOCALE_COOKIE).toBe("NEXT_LOCALE");
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("ru")).toBe("ru");
  });

  it("ships both complete locale dictionaries", () => {
    expect(Object.keys(messagesByLocale.ru).sort()).toEqual(
      Object.keys(messagesByLocale.en).sort(),
    );
  });
});
