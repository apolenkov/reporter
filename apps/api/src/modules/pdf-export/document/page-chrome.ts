import type { AppLocale } from "@weeklyreport/shared";

import { formatReportDocumentLabel } from "./report-document-label.js";

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const CHROME_STYLE =
  "box-sizing: border-box; width: 100%; padding: 0; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 9px; color: #555;";

const FOOTER_PAGE_LABEL: Readonly<Record<AppLocale, string>> = {
  en: 'Page <span class="pageNumber"></span> of <span class="totalPages"></span>',
  ru: 'Страница <span class="pageNumber"></span> из <span class="totalPages"></span>',
};

function escapeHtml(value: string): string {
  return value.replaceAll(/[&<>"']/gu, (char) => HTML_ESCAPES[char] ?? char);
}

export function buildPdfHeaderHtml(locale: AppLocale, periodStart: Date, periodEnd: Date): string {
  const label = escapeHtml(formatReportDocumentLabel(locale, periodStart, periodEnd));
  return `<div style="${CHROME_STYLE}">${label}</div>`;
}

export function buildPdfFooterHtml(locale: AppLocale): string {
  return `<div style="${CHROME_STYLE}">${FOOTER_PAGE_LABEL[locale]}</div>`;
}
