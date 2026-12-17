"use client";

import "../styles/app.css";

import type { JSX } from "react";

import { readBrowserLocale } from "../i18n/browser-locale";
import { I18nProvider } from "../i18n/provider";
import { ErrorRecoveryContent } from "./error-recovery-content";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): JSX.Element {
  const locale = readBrowserLocale();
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
