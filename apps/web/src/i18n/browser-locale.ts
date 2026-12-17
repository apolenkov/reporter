import { type AppLocale, LOCALE_COOKIE, resolveLocale } from "./config";

// For browser code that runs outside `I18nProvider`: the crash screen and
// helpers called without a component.
export function readBrowserLocale(): AppLocale {
  const prefix = `${LOCALE_COOKIE}=`;
  const cookies = typeof document === "undefined" ? [] : document.cookie.split(";");
  const entry = cookies.map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return resolveLocale(entry?.slice(prefix.length));
}
