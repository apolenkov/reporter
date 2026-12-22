"use client";

import "../styles/app.css";

import type { JSX } from "react";

import { readBrowserLocale } from "../i18n/browser-locale";
import { crashCopy } from "../i18n/dictionaries/crash-copy";
import { forgetFailedLoad } from "../i18n/dictionaries/registry";
import { ErrorRecoveryContent } from "./error-recovery-content";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): JSX.Element {
  const locale = readBrowserLocale();
  // A dictionary that failed to load is kept rejected; without forgetting it a retry shows this screen again.
  const retry = (): void => {
    forgetFailedLoad(locale);
    reset();
  };
  return (
    <html lang={locale}>
      <body>
        <ErrorRecoveryContent copy={crashCopy[locale]} error={error} reset={retry} />
      </body>
    </html>
  );
}
