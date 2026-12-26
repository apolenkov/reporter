// Keep formatter locale choices explicit; period ranges use UTC so dates do not
// shift across local UTC offsets.

import {
  DAYS_PER_WEEK,
  formatOrganizationClock,
  formatOrganizationDate,
  formatOrganizationMomentWithYear,
  HOURS_PER_DAY,
  MINUTES_PER_HOUR,
  MS_PER_DAY,
  MS_PER_SECOND,
  MS_PER_WEEK,
  SECONDS_PER_MINUTE,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createFormatterFor, createTranslatorFor } from "../../../i18n/translate";

type DateInput = Date | string | null | undefined;
export type RelativePastVariant = "compact" | "long" | "activity";

// ISO-8601 week numbering: week 1 is the week containing the year's first
// Thursday (equivalently, the week containing Jan 4). Shifting a date to the
// Thursday of its week makes the year-boundary weeks resolve correctly.
const ISO_PIVOT_WEEKDAY_OFFSET = 3;
const ISO_PIVOT_JANUARY_DAY = 4;
const ACTIVITY_JUST_NOW_THRESHOLD_SECONDS = 30;

function formatterFor(locale: AppLocale) {
  return createFormatterFor(locale);
}

function monthShortLabel(date: Date, locale: AppLocale): string {
  return formatterFor(locale).dateTime(date, { month: "short", timeZone: "UTC" });
}

function dayLabel(date: Date, locale: AppLocale): string {
  return formatterFor(locale).dateTime(date, { day: "numeric", timeZone: "UTC" });
}

function shortDateLabel(date: Date, locale: AppLocale): string {
  return formatterFor(locale).dateTime(date, { month: "short", day: "numeric", timeZone: "UTC" });
}

// Same UTC month and day: one compact label names the whole range.
function isSameUtcDay(s: Date, e: Date): boolean {
  return sameUtcMonth(s, e) && s.getUTCDate() === e.getUTCDate();
}

function sameUtcMonth(s: Date, e: Date): boolean {
  return s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
}

// Inside one month Russian names the month once, after both days.
function ruPeriodRange(s: Date, e: Date, locale: AppLocale): string {
  if (sameUtcMonth(s, e))
    return `${dayLabel(s, locale)}–${dayLabel(e, locale)} ${monthShortLabel(s, locale)}`;
  return `${shortDateLabel(s, locale)} — ${shortDateLabel(e, locale)}`;
}

function enPeriodRange(s: Date, e: Date, locale: AppLocale): string {
  if (sameUtcMonth(s, e)) return `${shortDateLabel(s, locale)}–${dayLabel(e, locale)}`;
  return `${shortDateLabel(s, locale)}–${shortDateLabel(e, locale)}`;
}

// UTC getUTC* accessors prevent off-by-one day shifts in UTC+N timezones.
export function formatPeriodRange(
  start: DateInput,
  end: DateInput,
  locale: AppLocale = "en",
): string {
  if (!start || !end) return "\u2014";
  const s = toDate(start);
  const e = toDate(end);
  if (isSameUtcDay(s, e)) return shortDateLabel(s, locale);
  return locale === "ru" ? ruPeriodRange(s, e, locale) : enPeriodRange(s, e, locale);
}

/** Date and time in the explicitly supplied time zone. */
export function formatDateTime(date: DateInput, locale: AppLocale, timeZone: string): string {
  if (!date) return "\u2014";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return d.toLocaleString(locale === "en" ? "en-US" : "ru-RU", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    });
  }
  return formatterFor(locale).dateTime(d, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
}

/** The calendar day of a moment in the given time zone, as `YYYY-MM-DD`. */
export function toZonedDayString(moment: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(moment);
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

/** The organization's time zone decides which day is "today". */
interface RecentMomentClock {
  readonly timeZone: string;
  readonly now?: Date;
}

/**
 * Clock time with the zone label for today ("14:05 MSK"), with the organization
 * date for an earlier day; "today" is the calendar day in the organization's
 * time zone, not the browser's.
 */
export function formatRecentMoment(
  epochMs: number,
  locale: AppLocale,
  { timeZone, now = new Date() }: RecentMomentClock,
): string {
  const moment = new Date(epochMs);
  if (Number.isNaN(moment.getTime())) return formatDateTime(moment, locale, timeZone);
  if (toZonedDayString(moment, timeZone) === toZonedDayString(now, timeZone)) {
    return formatOrganizationClock(moment, timeZone, locale);
  }
  return formatOrganizationMomentWithYear(moment, timeZone, { locale, now });
}

// `YYYY-MM-DD` prefix of an ISO-8601 timestamp.
const ISO_DATE_LENGTH = 10;

// UTC date-only string: the value shape `<input type="date">` reads and writes,
// and the one the API parses back as `${value}T00:00:00.000Z`.
export function toIsoDateString(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

// Compact day label ("Jul 26"); UTC so a date-only value never shifts a day.
export function formatTimestampShort(date: Date, locale: AppLocale = "en"): string {
  return shortDateLabel(date, locale);
}

// Single-date label with year ("Jul 5, 2026"); UTC so the day never shifts in UTC+N.
export function formatDateWithYear(date: Date, locale: AppLocale = "en"): string {
  return formatterFor(locale).dateTime(date, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatRelativeHours(
  hours: number,
  variant: RelativePastVariant,
  locale: AppLocale,
): string {
  const t = createTranslatorFor(locale, "common");
  if (variant === "long") {
    return t("relativePast.hoursAgoLong", { hours });
  }
  return t("relativePast.hoursAgoCompact", { hours });
}

export interface RelativePastOptions {
  readonly now: Date;
  /** The organization's time zone: it decides where one day ends. */
  readonly timeZone: string;
  readonly variant?: RelativePastVariant;
  readonly locale?: AppLocale;
}

// A day or more ago: days are counted and dates named on the organization's calendar.
function formatPastDay(date: Date, options: Required<RelativePastOptions>): string {
  const { now, timeZone, variant, locale } = options;
  if (variant !== "activity") return formatOrganizationDate(date, timeZone, locale);
  const between =
    Date.parse(toZonedDayString(now, timeZone)) - Date.parse(toZonedDayString(date, timeZone));
  // A day lengthened by a clock change can hold 24 hours; it still reads as one day ago.
  const days = Math.max(1, between / MS_PER_DAY);
  return days < DAYS_PER_WEEK
    ? createTranslatorFor(locale, "common")("relativePast.daysAgo", { days })
    : formatterFor(locale).dateTime(date, { timeZone });
}

export function formatRelativePast(date: Date, options: RelativePastOptions): string {
  const { now, variant = "compact", locale = "en" } = options;
  const t = createTranslatorFor(locale, "common");
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / MS_PER_SECOND));
  if (
    variant === "activity" &&
    diffSeconds >= ACTIVITY_JUST_NOW_THRESHOLD_SECONDS &&
    diffSeconds < SECONDS_PER_MINUTE
  ) {
    return t("relativePast.secondsAgo", { count: diffSeconds });
  }
  if (diffSeconds < SECONDS_PER_MINUTE) return t("relativePast.justNow");
  const minutes = Math.floor(diffSeconds / SECONDS_PER_MINUTE);
  if (minutes < MINUTES_PER_HOUR) return t("relativePast.minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return formatRelativeHours(hours, variant, locale);
  return formatPastDay(date, { ...options, variant, locale });
}

function toDate(date: Date | string): Date {
  return date instanceof Date ? date : new Date(date);
}

// Thursday of the ISO week containing `utcMidnight`. Day arithmetic in whole
// milliseconds is exact here because the input is UTC midnight (no DST steps).
function isoWeekThursday(utcMidnight: Date): Date {
  const dayNum = (utcMidnight.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  return new Date(utcMidnight.getTime() + (ISO_PIVOT_WEEKDAY_OFFSET - dayNum) * MS_PER_DAY);
}

export function isoWeekNumber(date: Date | string): number {
  const d = toDate(date);
  const thursday = isoWeekThursday(
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())),
  );
  // Year is read off the shifted Thursday, so a Dec/Jan boundary week counts
  // against the ISO year that owns it.
  const firstThursday = isoWeekThursday(
    new Date(Date.UTC(thursday.getUTCFullYear(), 0, ISO_PIVOT_JANUARY_DAY)),
  );
  const diffMs = thursday.getTime() - firstThursday.getTime();
  return 1 + Math.round(diffMs / MS_PER_WEEK);
}

export function formatWeekLabel(date: Date | string, locale: AppLocale = "en"): string {
  return createTranslatorFor(locale, "common")("weekLabel", { week: isoWeekNumber(date) });
}

// Stored labels keep a person's own name; an untouched English default such
// as "Week 52" follows the active interface language. The default is spelled
// out here: a Russian page has no English dictionary to read it from.
export function formatStoredWeekLabel(
  periodStart: Date | string,
  storedLabel: string | null | undefined,
  locale: AppLocale = "en",
): string {
  const localized = formatWeekLabel(periodStart, locale);
  if (!storedLabel || storedLabel === `Week ${isoWeekNumber(periodStart)}`) return localized;
  return storedLabel;
}

export function formatPeriodRangeWithYear(
  start: DateInput,
  end: DateInput,
  locale: AppLocale = "en",
): string {
  if (!start || !end) return "\u2014";
  const s = toDate(start);
  const e = toDate(end);
  const sYear = s.getUTCFullYear();
  const eYear = e.getUTCFullYear();
  const range = formatPeriodRange(s, e, locale);
  // Russian puts no comma before the year.
  if (sYear === eYear) return `${range}${locale === "ru" ? "" : ","} ${String(sYear)}`;
  if (locale === "ru") {
    return `${shortDateLabel(s, locale)} ${String(sYear)} — ${shortDateLabel(e, locale)} ${String(eYear)}`;
  }
  return `${shortDateLabel(s, locale)}, ${String(sYear)}–${shortDateLabel(e, locale)}, ${String(eYear)}`;
}

export function formatPeriodLabel(
  start: DateInput,
  end: DateInput,
  locale: AppLocale = "en",
): string {
  if (!start || !end) return createTranslatorFor(locale, "common")("periodUnavailable");
  return `${formatWeekLabel(start, locale)}, ${formatPeriodRangeWithYear(start, end, locale)}`;
}

export function joinPeriodLabel(
  weekLabel: string | null | undefined,
  dateRange: string | null | undefined,
  locale: AppLocale = "en",
): string {
  const week = weekLabel?.trim();
  const range = dateRange?.trim();
  if (week && range) return `${week}, ${range}`;
  // An empty label counts as absent here, so the checks stay truthiness tests.
  if (week) return week;
  if (range) return range;
  return createTranslatorFor(locale, "common")("periodUnavailable");
}
