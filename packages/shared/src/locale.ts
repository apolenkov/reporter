import { z } from "zod";

/** Interface languages the product supports. */
export const LOCALES = ["ru", "en"] as const;

/** One of the supported interface languages. */
export type AppLocale = (typeof LOCALES)[number];

/** Language used when nobody has chosen one. */
export const DEFAULT_LOCALE: AppLocale = "ru";

/** Cookie that carries the chosen language to the server and the PDF renderer. */
export const LOCALE_COOKIE = "NEXT_LOCALE" as const;

/** Accepts a supported language and rejects everything else. */
export const appLocaleSchema = z.enum(LOCALES);

/**
 * Reads the language from the cookie value. The browser language is deliberately
 * ignored: Russian stays the base interface and only an explicit choice switches it.
 */
export function resolveLocale(value: string | null | undefined): AppLocale {
  return value === "en" ? "en" : DEFAULT_LOCALE;
}
