import type { AppLocale } from "@weeklyreport/shared";

import { formatReportDocumentLabel } from "./report-document-label.js";

const LINE_BREAKS = /[\r\n]+/gu;
/** ASCII control characters only: \p{Cc} without the C1 range. */
const CONTROL_CHARS = /[^\P{Cc}\u0080-\u009F]/gu;
const NON_ASCII = /[^\x20-\x7E]/gu;
const QUOTED_STRING_SPECIALS = /(["\\])/gu;
const RFC_5987_UNRESERVED_TO_ENCODE = /[!'()*]/gu;
const HEX_RADIX = 16;

export function sanitizeAttachmentFileName(value: string): string {
  return value.replaceAll(LINE_BREAKS, " ").replaceAll(CONTROL_CHARS, "").trim();
}

function asciiFallback(value: string): string {
  return sanitizeAttachmentFileName(value)
    .replaceAll(NON_ASCII, "_")
    .replaceAll(QUOTED_STRING_SPECIALS, "\\$1");
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replaceAll(
    RFC_5987_UNRESERVED_TO_ENCODE,
    (char) => `%${char.charCodeAt(0).toString(HEX_RADIX).toUpperCase()}`,
  );
}

// RFC 6266 attachment value with an ASCII quoted fallback and UTF-8 filename*.
export function buildAttachmentContentDisposition(filename: string, asciiName = filename): string {
  const cleanName = sanitizeAttachmentFileName(filename);
  const fallback = asciiFallback(asciiName) || "report.pdf";
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(cleanName)}`;
}

export interface ReportFileNames {
  readonly utf8: string;
  readonly asciiFallback: string;
}

export function buildReportFileNames(
  locale: AppLocale,
  periodStart: Date,
  periodEnd: Date,
): ReportFileNames {
  const utf8 = `${formatReportDocumentLabel(locale, periodStart, periodEnd)}.pdf`;
  const asciiFallback = `${formatReportDocumentLabel("en", periodStart, periodEnd).replaceAll("–", "-")}.pdf`;
  return { utf8, asciiFallback };
}
