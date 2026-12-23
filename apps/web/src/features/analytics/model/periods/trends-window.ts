import { DAYS_PER_WEEK } from "@weeklyreport/shared";

import { toIsoDateString } from "../../../../shared/lib/format/format-date";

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

// Anchor the rolling UTC window to now; the year window clamps month length so
// Feb 29 does not overflow into March and drop the oldest report.
export function deriveTrendsWindow(
  now: Date,
  range: TrendsWindowRange = "weeks",
): {
  periodFrom: string;
  periodTo: string;
} {
  return range === "year" ? deriveYearWindow(now) : deriveWeeksWindow(now);
}
