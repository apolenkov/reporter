import { type AppTheme, resolveTheme, THEME_COOKIE } from "./config";

// Browser code that runs outside `ThemeProvider`: the crash screen reads the
// same cookie the server layout reads.
export function readBrowserTheme(): AppTheme {
  const prefix = `${THEME_COOKIE}=`;
  const cookies = typeof document === "undefined" ? [] : document.cookie.split(";");
  const entry = cookies.map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return resolveTheme(entry?.slice(prefix.length));
}
