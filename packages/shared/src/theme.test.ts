import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, resolveTheme, THEME_COOKIE, themeAttribute, THEMES } from "./theme.js";

describe("shared theme contract", () => {
  it("exports the cookie name, the supported themes and the light default", () => {
    expect(THEME_COOKIE).toBe("NEXT_THEME");
    expect(THEMES).toEqual(["system", "light", "dark"]);
    expect(DEFAULT_THEME).toBe("light");
  });

  it.each([undefined, null, "", "blue", "DARK"])("falls back to light for «%s»", (value) => {
    expect(resolveTheme(value)).toBe("light");
  });

  it.each(THEMES)("keeps the explicit choice «%s»", (theme) => {
    expect(resolveTheme(theme)).toBe(theme);
  });

  it("names an html attribute only for light and dark", () => {
    expect(themeAttribute("light")).toBe("light");
    expect(themeAttribute("dark")).toBe("dark");
    expect(themeAttribute("system")).toBeNull();
  });
});
