import { MS_PER_DAY } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";

const INTL_LOCALES: Readonly<Record<AppLocale, string>> = { en: "en-US", ru: "ru-RU" };
const LAST_DAY_OFFSET = 6;

/** Node and browsers put different space characters into dates, which breaks hydration. */
export function plainSpaces(text: string): string {
  return text.replaceAll(/\s+/gu, " ");
}

/**
 * The calendar days of a reporting week, read in UTC, month names in full. The year
 * shows only when neither end of the week is in the current one. An invalid
 * start gives an empty string, so the caller can fall back to the period label.
 */
export function formatWeekRange(periodStart: Date, locale: AppLocale, now: Date): string {
  if (Number.isNaN(periodStart.getTime())) return "";
  const end = new Date(periodStart.getTime() + LAST_DAY_OFFSET * MS_PER_DAY);
  const startYear = periodStart.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  const currentYear = now.getUTCFullYear();
  const current = startYear === currentYear || endYear === currentYear;
  const format = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(current ? {} : { year: "numeric" }),
  });
  // A range across the new year would bring both years back on its own.
  const range =
    current && startYear !== endYear
      ? `${format.format(periodStart)} – ${format.format(end)}`
      : format.formatRange(periodStart, end);
  return (
    plainSpaces(range)
      .replaceAll("—", "–")
      // Keep adjacent day numbers together while leaving month names free to wrap.
      .replace(/(\d) ?– ?(\d)/u, "$1–\u2060$2")
  );
}
