import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { printStatusColor, TEXT_PRIMARY, TEXT_SECONDARY } from "./print-report-theme";

// Error heading uses the blocked/danger red from the print status palette.
const ERROR_HEADING_COLOR = printStatusColor("blocked");

export const PRINT_STATE = {
  error: "error",
  ready: "ready",
} as const;

// A4 portrait width: the shell must not exceed the print page it renders onto.
const A4_PAGE_WIDTH = "210mm";

export const SHELL_STYLE = {
  backgroundColor: "#ffffff",
  color: TEXT_PRIMARY,
  fontFamily: "var(--font-onest), ui-sans-serif, system-ui, sans-serif",
  fontSize: "12px",
  maxWidth: A4_PAGE_WIDTH,
  margin: "0 auto",
  padding: "24px",
} as const;

interface PrintReportShellProps {
  readonly reportId: string;
  readonly locale?: AppLocale;
}

export function ErrorShell({ reportId, locale = "en" }: PrintReportShellProps): JSX.Element {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-print-state={PRINT_STATE.error}
      style={SHELL_STYLE}
      role="alert"
    >
      <h1
        style={{
          margin: "0 0 8px",
          fontSize: "16px",
          color: ERROR_HEADING_COLOR,
        }}
      >
        {t("errorTitle")}
      </h1>
      <p style={{ color: TEXT_SECONDARY }}>{t("errorBody", { reportId })}</p>
    </main>
  );
}
