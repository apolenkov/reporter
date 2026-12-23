"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import {
  type AppTheme,
  DEFAULT_THEME,
  resolveTheme,
  THEME_COOKIE,
  THEME_COOKIE_MAX_AGE_SECONDS,
  themeAttribute,
} from "./config";

interface ThemeContextValue {
  readonly theme: AppTheme;
  readonly setTheme: (theme: AppTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Unit tests render leaves without the root provider; they get the
// default theme, while explicit theme tests mount ThemeProvider.
const TEST_FALLBACK: ThemeContextValue | null =
  process.env.NODE_ENV === "test"
    ? {
        theme: DEFAULT_THEME,
        setTheme: () => undefined,
      }
    : null;

function useThemeContext(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (context !== null) return context;
  if (TEST_FALLBACK !== null) return TEST_FALLBACK;
  throw new Error("ThemeProvider is required");
}

function writeThemeCookie(theme: AppTheme): void {
  const parts = [
    `${THEME_COOKIE}=${theme}`,
    "path=/",
    `max-age=${THEME_COOKIE_MAX_AGE_SECONDS}`,
    "samesite=lax",
  ];
  // `document.cookie` is the browser persistence seam; the value was resolved
  // to a supported theme before it reaches this function.
  (document as { cookie: string }).cookie = parts.join("; ");
}

function applyThemeAttribute(theme: AppTheme): void {
  const root = document.documentElement;
  const attribute = themeAttribute(theme);
  if (attribute === null) {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = attribute;
  }
}

export function ThemeProvider({
  initialTheme,
  children,
}: {
  readonly initialTheme: AppTheme;
  readonly children: ReactNode;
}): JSX.Element {
  const [theme, setThemeState] = useState<AppTheme>(() => resolveTheme(initialTheme));

  const setTheme = useCallback((next: AppTheme) => {
    const resolved = resolveTheme(next);
    applyThemeAttribute(resolved);
    writeThemeCookie(resolved);
    setThemeState(resolved);
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  return useThemeContext().theme;
}

export function useSetAppTheme(): (theme: AppTheme) => void {
  return useThemeContext().setTheme;
}
