// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";

import { readBrowserTheme } from "./browser-theme";
import { DEFAULT_THEME, resolveTheme, THEME_COOKIE, themeAttribute, THEMES } from "./config";

afterEach(() => {
  document.cookie = `${THEME_COOKIE}=; max-age=0; path=/`;
});

describe("theme choice resolution", () => {
  it("uses the NEXT_THEME cookie, three choices and the light default", () => {
    expect(THEME_COOKIE).toBe("NEXT_THEME");
    expect(THEMES).toEqual(["system", "light", "dark"]);
    expect(DEFAULT_THEME).toBe("light");
    expect(resolveTheme(undefined)).toBe("light");
    expect(resolveTheme(null)).toBe("light");
    expect(resolveTheme("")).toBe("light");
  });

  it("accepts the three choices and turns every other value into light", () => {
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme("dark")).toBe("dark");
    expect(resolveTheme("system")).toBe("system");
    expect(resolveTheme("blue")).toBe("light");
    expect(resolveTheme("DARK")).toBe("light");
  });

  it("maps only explicit choices to an html attribute", () => {
    expect(themeAttribute("light")).toBe("light");
    expect(themeAttribute("dark")).toBe("dark");
    expect(themeAttribute("system")).toBeNull();
    expect(themeAttribute("blue")).toBeNull();
    expect(themeAttribute(undefined)).toBeNull();
  });
});

describe("browser theme reader", () => {
  it("reads the same cookie as the server layout", () => {
    expect(readBrowserTheme()).toBe("light");
    document.cookie = `${THEME_COOKIE}=system; path=/`;
    expect(readBrowserTheme()).toBe("system");
    document.cookie = `${THEME_COOKIE}=dark; path=/`;
    expect(readBrowserTheme()).toBe("dark");
    document.cookie = `${THEME_COOKIE}=light; path=/`;
    expect(readBrowserTheme()).toBe("light");
    document.cookie = `${THEME_COOKIE}=mystery; path=/`;
    expect(readBrowserTheme()).toBe("light");
  });
});
