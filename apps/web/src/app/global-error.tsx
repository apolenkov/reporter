"use client";

import "../styles/app.css";

import type { JSX } from "react";

import { type AppLocale, DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "../i18n/config";
import { I18nProvider } from "../i18n/provider";
import { ErrorRecoveryContent } from "./error-recovery-content";

function readGlobalErrorLocale(): AppLocale {
  if (typeof document !== "undefined") {
    const prefix = `${LOCALE_COOKIE}=`;
    const entry = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    if (entry !== undefined) {
      return resolveLocale(entry.slice(prefix.length));
    }
  }
  return process.env.NODE_ENV === "test" ? "en" : DEFAULT_LOCALE;
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): JSX.Element {
  const locale = readGlobalErrorLocale();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider initialLocale={locale}>
          <ErrorRecoveryContent error={error} reset={reset} />
        </I18nProvider>
      </body>
    </html>
  );
}
