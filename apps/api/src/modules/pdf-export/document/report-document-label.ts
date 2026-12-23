import type { AppLocale } from "@weeklyreport/shared";

const MS_PER_DAY = 86_400_000;
const ISO_WEEK_PIVOT_WEEKDAY = 4;
const DAYS_PER_WEEK = 7;

const INTL_LOCALES: Readonly<Record<AppLocale, string>> = {
  en: "en-US",
  ru: "ru-RU",
};

const LABEL_PREFIX: Readonly<Record<AppLocale, (week: number) => string>> = {
  en: (week) => `Report, week ${String(week)}, `,
  ru: (week) => `Отчёт, неделя ${String(week)}, `,
};

// ISO-8601 week numbering: week 1 contains January 4, so moving the date to
// the Thursday of its week resolves year boundaries.
export function isoWeekNumber(date: Date): number {
  const pivot = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = pivot.getUTCDay() || DAYS_PER_WEEK;
  pivot.setUTCDate(pivot.getUTCDate() + ISO_WEEK_PIVOT_WEEKDAY - weekday);
  const yearStart = new Date(Date.UTC(pivot.getUTCFullYear(), 0, 1));
  const elapsedDays = Math.round((pivot.getTime() - yearStart.getTime()) / MS_PER_DAY) + 1;
  return Math.ceil(elapsedDays / DAYS_PER_WEEK);
}

function monthShort(date: Date, locale: AppLocale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "short", timeZone: "UTC" })
    .format(date)
    .replaceAll(/\.$/gu, "");
}

function dayOfMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" }).format(date);
}

function dayAndMonth(date: Date, locale: AppLocale): string {
  const day = dayOfMonth(date);
  const month = monthShort(date, locale);
  return locale === "ru" ? `${day} ${month}` : `${month} ${day}`;
}

function formatSameMonthRange(start: Date, end: Date, locale: AppLocale): string {
  const month = monthShort(start, locale);
  const days = `${dayOfMonth(start)}–${dayOfMonth(end)}`;
  return locale === "ru" ? `${days} ${month}` : `${month} ${days}`;
}

// The year stands once at the end; a week across New Year names both years.
function formatReportDateRange(start: Date, end: Date, locale: AppLocale): string {
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  if (startYear !== endYear) {
    return `${dayAndMonth(start, locale)} ${String(startYear)} – ${dayAndMonth(end, locale)} ${String(endYear)}`;
  }
  const range =
    start.getUTCMonth() === end.getUTCMonth()
      ? formatSameMonthRange(start, end, locale)
      : `${dayAndMonth(start, locale)} – ${dayAndMonth(end, locale)}`;
  return `${range} ${String(endYear)}`;
}

// Human label shared by the attachment filename and the Gotenberg page header.
export function formatReportDocumentLabel(
  locale: AppLocale,
  periodStart: Date,
  periodEnd: Date,
): string {
  const week = isoWeekNumber(periodStart);
  const range = formatReportDateRange(periodStart, periodEnd, locale);
  return `${LABEL_PREFIX[locale](week)}${range}`;
}
