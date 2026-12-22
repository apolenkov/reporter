"use client";

import "../styles/app.css";

import type { JSX } from "react";

import { readBrowserLocale } from "../i18n/browser-locale";
import { crashCopy } from "../i18n/dictionaries/crash-copy";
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
        <ErrorRecoveryContent copy={crashCopy[locale]} error={error} reset={reset} />
      </body>
    </html>
  );
}
