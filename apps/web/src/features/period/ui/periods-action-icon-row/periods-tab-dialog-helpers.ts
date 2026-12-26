import {
  DAYS_PER_WEEK,
  fromOrganizationWallClock,
  MS_PER_DAY,
  type PeriodListItem,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import type { AppTranslator } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatPeriodRangeWithYear,
  toIsoDateString,
  toZonedDayString,
} from "../../../../shared/lib/format/format-date";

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

interface PeriodRange {
  readonly periodStart: string;
  readonly periodEnd: string;
}

interface PeriodRangeContext {
  readonly locale: AppLocale;
  readonly mode: "create" | "edit";
  readonly existing?: readonly PeriodListItem[] | undefined;
  readonly periodLengthDays?: number | undefined;
}

// The server compares both UTC boundaries inclusively. An omitted end follows
// the configured length, including the final millisecond of the last day.
function conflictingPeriod(
  values: PeriodRange,
  context: PeriodRangeContext,
): PeriodListItem | undefined {
  if (!values.periodStart || context.mode !== "create") return undefined;
  const start = Date.parse(`${values.periodStart}T00:00:00.000Z`);
  const end = values.periodEnd
    ? Date.parse(`${values.periodEnd}T23:59:59.999Z`)
    : defaultEnd(start, context.periodLengthDays);
  return context.existing
    ?.filter(
      (row) =>
        (row.periodState === "scheduled" || row.periodState === "open") &&
        row.periodStart.getTime() <= end &&
        row.periodEnd.getTime() >= start,
    )
    .toSorted((left, right) => right.periodStart.getTime() - left.periodStart.getTime())
    .at(0);
}

function defaultEnd(start: number, days: number | undefined): number {
  return days === undefined ? start : start + days * MS_PER_DAY - 1;
}

function isEndBeforeStart(periodStart: string, periodEnd: string) {
  return (
    Boolean(periodStart && periodEnd) &&
    new Date(`${periodEnd}T23:59:59.999Z`) < new Date(`${periodStart}T00:00:00.000Z`)
  );
}

function isInvalidEnd(periodEnd: string) {
  return periodEnd !== "" && Number.isNaN(new Date(`${periodEnd}T23:59:59.999Z`).getTime());
}

export function computePeriodEndError(
  values: PeriodRange,
  context: PeriodRangeContext,
  t: AppTranslator<"adminPeriod">,
): string | null {
  const { periodStart, periodEnd } = values;
  if (context.mode === "edit" && periodEnd === "") return t("dialog.periodEndRequired");
  if (isInvalidEnd(periodEnd)) {
    return t("dialog.periodEndInvalid");
  }
  if (isEndBeforeStart(periodStart, periodEnd)) {
    return t("dialog.periodEndBeforeStart");
  }
  const conflict = conflictingPeriod(values, context);
  if (!conflict) return null;
  const dates = formatPeriodRangeWithYear(conflict.periodStart, conflict.periodEnd, context.locale);
  return t("dialog.periodOverlap", { dates });
}
