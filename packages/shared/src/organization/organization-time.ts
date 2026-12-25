import type { AppLocale } from "../locale.js";
import { MS_PER_DAY, MS_PER_SECOND } from "../time.js";

const INTL_LOCALES: Readonly<Record<AppLocale, string>> = { en: "en-US", ru: "ru-RU" };

// The everyday name of a zone where one exists; Intl offers only an offset.
const ZONE_NAMES: Readonly<Record<string, Readonly<Record<AppLocale, string>>>> = {
  "Europe/Moscow": { en: "MSK", ru: "МСК" },
};

/** Short name of the organization's time zone at a given moment: "MSK", "UTC+5". */
export function organizationZoneLabel(timeZone: string, at: Date, locale: AppLocale): string {
  const known = ZONE_NAMES[timeZone];
  if (known) return known[locale];
  const offset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find(({ type }) => type === "timeZoneName");
  return (offset?.value ?? timeZone).replace(/^GMT(?:\+0)?/u, "UTC");
}

interface MomentTextFormat {
  readonly locale: AppLocale;
  readonly includeYear: boolean;
}

function formatOrganizationMomentText(
  moment: Date,
  timeZone: string,
  { locale, includeYear }: MomentTextFormat,
): string {
  const text = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    ...(includeYear ? { year: "numeric" } : {}),
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: locale === "ru" ? "2-digit" : "numeric",
    minute: "2-digit",
    timeZone,
  }).format(moment);
  return `${text} ${organizationZoneLabel(timeZone, moment, locale)}`;
}

function organizationYear(moment: Date, timeZone: string): number {
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone })
    .formatToParts(moment)
    .find(({ type }) => type === "year")?.value;
  return Number(year);
}

/** Clock time on the organization's clock with its zone: "14:05 MSK". */
export function formatOrganizationClock(moment: Date, timeZone: string, locale: AppLocale): string {
  const time = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    hour: locale === "ru" ? "2-digit" : "numeric",
    minute: "2-digit",
    timeZone,
  }).format(moment);
  return `${time} ${organizationZoneLabel(timeZone, moment, locale)}`;
}

/** A moment on the organization's clock with its zone: "Fri, Dec 25, 6:00 PM MSK". */
export function formatOrganizationMoment(
  moment: Date,
  timeZone: string,
  locale: AppLocale,
): string {
  return formatOrganizationMomentText(moment, timeZone, { locale, includeYear: false });
}

interface MomentWithYearFormat {
  readonly locale: AppLocale;
  readonly now?: Date;
}

/**
 * A moment on the organization's clock with its zone and the year when it is
 * not the current year there: "Wed, Dec 23, 2026, 9:59 AM MSK".
 */
export function formatOrganizationMomentWithYear(
  moment: Date,
  timeZone: string,
  { locale, now = new Date() }: MomentWithYearFormat,
): string {
  const includeYear = organizationYear(moment, timeZone) !== organizationYear(now, timeZone);
  return formatOrganizationMomentText(moment, timeZone, { locale, includeYear });
}

/** A calendar day on the organization's clock: "Dec 25" / the matching local form. */
export function formatOrganizationDate(moment: Date, timeZone: string, locale: AppLocale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(moment);
}

// The zone's wall clock at a moment, encoded as if it were UTC.
function wallClockMs(moment: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
      timeZone,
    })
      .formatToParts(moment)
      .map(({ type, value }) => [type, Number(value)]),
  );
  return Date.UTC(
    parts.year ?? Number.NaN,
    (parts.month ?? Number.NaN) - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
}

function zoneOffsetMs(ms: number, timeZone: string): number {
  return wallClockMs(new Date(ms), timeZone) - Math.floor(ms / MS_PER_SECOND) * MS_PER_SECOND;
}

const WALL_CLOCK_LENGTH = "YYYY-MM-DDTHH:mm".length;

/** The organization's wall clock as an `<input type="datetime-local">` value. */
export function toOrganizationWallClock(moment: Date, timeZone: string): string {
  return new Date(wallClockMs(moment, timeZone)).toISOString().slice(0, WALL_CLOCK_LENGTH);
}

/**
 * The moment a `YYYY-MM-DDTHH:mm` wall clock names in the organization's zone;
 * an unparseable value gives an invalid Date. As in the server's deadline
 * calculation, a time skipped by a clock change moves forward and a repeated
 * one means its first occurrence.
 */
export function fromOrganizationWallClock(value: string, timeZone: string): Date {
  const wallMs = Date.parse(`${value}:00.000Z`);
  if (Number.isNaN(wallMs)) return new Date(Number.NaN);
  const before = zoneOffsetMs(wallMs - MS_PER_DAY, timeZone);
  const after = zoneOffsetMs(wallMs + MS_PER_DAY, timeZone);
  const matches = [before, after]
    .map((offset) => wallMs - offset)
    .filter((ms) => wallClockMs(new Date(ms), timeZone) === wallMs);
  return new Date(matches.length > 0 ? Math.min(...matches) : wallMs - before);
}
