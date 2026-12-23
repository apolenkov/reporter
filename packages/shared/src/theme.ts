const THEME_SYSTEM = "system";
const THEME_LIGHT = "light";
const THEME_DARK = "dark";

/** Visual theme choices the product offers; `system` follows the operating system. */
export const THEMES = [THEME_SYSTEM, THEME_LIGHT, THEME_DARK] as const;

/** One of the supported visual theme choices. */
export type AppTheme = (typeof THEMES)[number];

/** Theme used when nobody has chosen one or the cookie is unrecognized. */
export const DEFAULT_THEME: AppTheme = THEME_LIGHT;

/** Cookie that carries the chosen theme to the server and the browser. */
export const THEME_COOKIE = "NEXT_THEME" as const;

/** Reads the theme choice from the cookie value; unknown values stay light. */
export function resolveTheme(value: string | null | undefined): AppTheme {
  if (value === THEME_SYSTEM) return THEME_SYSTEM;
  if (value === THEME_DARK) return THEME_DARK;
  return DEFAULT_THEME;
}

/** Returns the explicit html data-theme value, or nothing for system and garbage. */
export function themeAttribute(value: string | null | undefined): "light" | "dark" | null {
  if (value === THEME_LIGHT) return THEME_LIGHT;
  if (value === THEME_DARK) return THEME_DARK;
  return null;
}
