import { DAYS_PER_WEEK, MS_PER_DAY } from "@weeklyreport/shared";
import { z } from "zod";

import { toIsoDateString, toZonedDayString } from "../../../../shared/lib/format/format-date";

export type TrendsWindowRange = "weeks" | "year";

export const TRENDS_RANGE_PARAM = "range";
const YEAR_VALUE = "year";
const WEEKS_IN_WINDOW = 12;
const WINDOW_DAYS = WEEKS_IN_WINDOW * DAYS_PER_WEEK;

export function trendsWindowRangeFromParam(value: string | null): TrendsWindowRange {
  return value === YEAR_VALUE ? "year" : "weeks";
}

export function trendsRangeParamValue(range: TrendsWindowRange): string | null {
  return range === "year" ? YEAR_VALUE : null;
}

function deriveYearWindow(now: Date): { periodFrom: string; periodTo: string } {
  const fromYear = now.getUTCFullYear() - 1;
  const month = now.getUTCMonth();
  // Day 0 of the NEXT month = last day of the target month.
  const lastDayOfTargetMonth = new Date(Date.UTC(fromYear, month + 1, 0)).getUTCDate();
  const day = Math.min(now.getUTCDate(), lastDayOfTargetMonth);
  const from = new Date(Date.UTC(fromYear, month, day));
  return { periodFrom: toIsoDateString(from), periodTo: toIsoDateString(now) };
}

function deriveWeeksWindow(now: Date): { periodFrom: string; periodTo: string } {
  const from = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - WINDOW_DAYS),
  );
  return { periodFrom: toIsoDateString(from), periodTo: toIsoDateString(now) };
}

// Treat the local calendar label as UTC midnight for DST-free day arithmetic.
// A report published early can already have this Sunday's period end.
function weekEnd(today: string): string {
  const day = new Date(today);
  const daysUntilSunday = (DAYS_PER_WEEK - day.getUTCDay()) % DAYS_PER_WEEK;
  return toIsoDateString(new Date(day.getTime() + daysUntilSunday * MS_PER_DAY));
}

// The dashboard passes the UTC period label used by published analytics.
// Ordinary visits and malformed links keep the organization's rolling window.
const periodDate = z.iso.date();
export function deriveTrendsWindow(
  now: Date,
  timeZone: string,
  options:
    | TrendsWindowRange
    | { readonly range: TrendsWindowRange; readonly periodTo: string | null } = "weeks",
): {
  periodFrom: string;
  periodTo: string;
} {
  const { range, periodTo } =
    typeof options === "string" ? { range: options, periodTo: null } : options;
  const end = periodDate.safeParse(periodTo);
  const today = toZonedDayString(now, timeZone);
  const anchor = new Date(end.success && end.data <= weekEnd(today) ? end.data : today);
  return range === "year" ? deriveYearWindow(anchor) : deriveWeeksWindow(anchor);
}
