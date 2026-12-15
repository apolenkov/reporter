// Keep formatter locale choices explicit; period ranges use UTC so dates do not
// shift across local UTC offsets.

import {
  DAYS_PER_WEEK,
  HOURS_PER_DAY,
  MINUTES_PER_HOUR,
  MS_PER_DAY,
  MS_PER_SECOND,
  MS_PER_WEEK,
  SECONDS_PER_MINUTE,
} from "@weeklyreport/shared";

type DateInput = Date | string | null | undefined;
export type RelativePastVariant = "compact" | "long" | "activity";

// ISO-8601 week numbering: week 1 is the week containing the year's first
// Thursday (equivalently, the week containing Jan 4). Shifting a date to the
// Thursday of its week makes the year-boundary weeks resolve correctly.
const ISO_PIVOT_WEEKDAY_OFFSET = 3;
const ISO_PIVOT_JANUARY_DAY = 4;
const ACTIVITY_JUST_NOW_THRESHOLD_SECONDS = 30;

export function formatDateTime(date: DateInput): string {
  if (!date) return "\u2014";
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// `YYYY-MM-DD` prefix of an ISO-8601 timestamp.
const ISO_DATE_LENGTH = 10;

// UTC date-only string: the value shape `<input type="date">` reads and writes,
// and the one the API parses back as `${value}T00:00:00.000Z`.
export function toIsoDateString(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

const MONTHS_SHORT: readonly string[] = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Throw on out-of-range rather than a silent "" that would blank the month label.
function monthShortLabel(date: Date): string {
  const label = MONTHS_SHORT[date.getUTCMonth()];
  if (label === undefined) throw new Error("month index out of range");
  return label;
}

// Compact day label ("Jul 26"); UTC so a date-only value never shifts a day.
export function formatTimestampShort(date: Date): string {
  return `${monthShortLabel(date)} ${date.getUTCDate()}`;
}

// Single-date label with year ("Jul 5, 2026"); UTC so the day never shifts in UTC+N.
export function formatDateWithYear(date: Date): string {
  return `${formatTimestampShort(date)}, ${date.getUTCFullYear()}`;
}

function formatRelativeHours(hours: number, variant: RelativePastVariant): string {
  if (variant === "long") {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  return hours === 1 ? "1h ago" : `${hours}h ago`;
}

export function formatRelativePast(
  date: Date,
  now: Date,
  variant: RelativePastVariant = "compact",
): string {
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / MS_PER_SECOND));
  if (
    variant === "activity" &&
    diffSeconds >= ACTIVITY_JUST_NOW_THRESHOLD_SECONDS &&
    diffSeconds < SECONDS_PER_MINUTE
  ) {
    return `${diffSeconds}s ago`;
  }
  if (diffSeconds < SECONDS_PER_MINUTE) return "just now";
  const minutes = Math.floor(diffSeconds / SECONDS_PER_MINUTE);
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min ago`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return formatRelativeHours(hours, variant);
  if (variant !== "activity") return formatTimestampShort(date);
  const days = Math.floor(hours / HOURS_PER_DAY);
  return days < DAYS_PER_WEEK
    ? `${days}d ago`
    : date.toLocaleDateString("en-US", { timeZone: "UTC" });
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

export function formatWeekLabel(date: Date | string): string {
  return `Week ${isoWeekNumber(date)}`;
}

// UTC getUTC* accessors prevent off-by-one day shifts in UTC+N timezones.
export function formatPeriodRange(start: DateInput, end: DateInput): string {
  if (!start || !end) return "\u2014";
  const s = toDate(start);
  const e = toDate(end);
  const sMonth = monthShortLabel(s);
  const sDay = s.getUTCDate();
  const eMonth = monthShortLabel(e);
  const eDay = e.getUTCDate();
  if (s.getUTCMonth() === e.getUTCMonth()) {
    return `${sMonth} ${sDay}\u2013${eDay}`;
  }
  return `${sMonth} ${sDay}\u2013${eMonth} ${eDay}`;
}

export function formatPeriodRangeWithYear(start: DateInput, end: DateInput): string {
  if (!start || !end) return "\u2014";
  const s = toDate(start);
  const e = toDate(end);
  const sMonth = monthShortLabel(s);
  const eMonth = monthShortLabel(e);
  const sDay = s.getUTCDate();
  const eDay = e.getUTCDate();
  const eYear = e.getUTCFullYear();
  if (s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear()) {
    if (sDay === eDay) return `${sMonth} ${sDay}, ${eYear}`;
    return `${sMonth} ${sDay}–${eDay}, ${eYear}`;
  }
  if (s.getUTCFullYear() === e.getUTCFullYear()) {
    return `${sMonth} ${sDay}–${eMonth} ${eDay}, ${eYear}`;
  }
  return `${sMonth} ${sDay}, ${s.getUTCFullYear()}–${eMonth} ${eDay}, ${eYear}`;
}

export function formatPeriodLabel(start: DateInput, end: DateInput): string {
  if (!start || !end) return "Period unavailable";
  return `${formatWeekLabel(start)}, ${formatPeriodRangeWithYear(start, end)}`;
}

export function joinPeriodLabel(
  weekLabel: string | null | undefined,
  dateRange: string | null | undefined,
): string {
  const week = weekLabel?.trim();
  const range = dateRange?.trim();
  if (week && range) return `${week}, ${range}`;
  return week || range || "Period unavailable";
}
