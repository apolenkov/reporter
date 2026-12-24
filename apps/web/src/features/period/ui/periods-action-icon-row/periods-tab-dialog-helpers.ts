import { DAYS_PER_WEEK, fromOrganizationWallClock } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { toIsoDateString, toZonedDayString } from "../../../../shared/lib/format/format-date";

const ISO_DATE_LENGTH = 10;
const NEXT_MONDAY_OFFSET_BASE = DAYS_PER_WEEK + 1;

// Scheduler-aligned default start date. Manual periods are not restricted to
// Mondays; this only keeps the untouched create dialog on the weekly cadence.
export function nextMonday(from: Date, timeZone: string): string {
  // The organization's calendar day of `from`, held as UTC midnight.
  const today = new Date(toZonedDayString(from, timeZone));
  // getUTCDay: 0=Sun, 1=Mon..6=Sat. For Sun add 1 day; for any other
  // weekday add (NEXT_MONDAY_OFFSET_BASE - day) % DAYS_PER_WEEK days. For
  // Monday this evaluates to 0 → returns that day itself.
  const day = today.getUTCDay();
  const offset = day === 0 ? 1 : (NEXT_MONDAY_OFFSET_BASE - day) % DAYS_PER_WEEK;
  // Date.UTC normalises the day overflow and pins the time to UTC midnight.
  const monday = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset),
  );
  // Render as `YYYY-MM-DD` for the date input value.
  return toIsoDateString(monday);
}

function periodBoundsErrorKey(day: string, periodStart: string, periodEnd: string) {
  if (periodStart && day < periodStart) return "dialog.deadlineBeforeStart";
  if (periodEnd && day > periodEnd) return "dialog.deadlineAfterEnd";
  return null;
}

// The deadline's calendar day on the organization's clock must fall within
// [periodStart, periodEnd]: the period bounds are calendar days, not moments.
export function computeDeadlineError(args: {
  readonly deadline: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly timeZone: string;
  readonly locale?: AppLocale;
}): string | null {
  const { deadline, periodStart, periodEnd, timeZone, locale = "en" } = args;
  if (!deadline) return null;
  const t = createTranslatorFor(locale, "adminPeriod");
  if (Number.isNaN(fromOrganizationWallClock(deadline, timeZone).getTime())) {
    return t("dialog.deadlineInvalid");
  }
  const day = deadline.slice(0, ISO_DATE_LENGTH);
  const boundsError = periodBoundsErrorKey(day, periodStart, periodEnd);
  return boundsError ? t(boundsError) : null;
}
