import { describe, expect, it } from "vitest";

import {
  appLocaleSchema,
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALES,
  resolveLocale,
} from "./locale.js";

describe("shared locale contract", () => {
  it("exports the canonical cookie name, supported locales, and Russian default", () => {
    expect(LOCALE_COOKIE).toBe("NEXT_LOCALE");
    expect(LOCALES).toEqual(["ru", "en"]);
    expect(DEFAULT_LOCALE).toBe("ru");
  });

  it("validates only ru and en with appLocaleSchema", () => {
    expect(appLocaleSchema.parse("ru")).toBe("ru");
    expect(appLocaleSchema.parse("en")).toBe("en");
    expect(appLocaleSchema.safeParse("de").success).toBe(false);
    expect(appLocaleSchema.safeParse("EN").success).toBe(false);
    expect(appLocaleSchema.safeParse("").success).toBe(false);
  });

  it("falls back to ru for absent or unknown locale values", () => {
    expect(resolveLocale(undefined)).toBe("ru");
    expect(resolveLocale(null)).toBe("ru");
    expect(resolveLocale("")).toBe("ru");
    expect(resolveLocale("de")).toBe("ru");
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("ru")).toBe("ru");
  });
});
