import { DAYS_PER_WEEK, MS_PER_DAY } from "@weeklyreport/shared";

export interface TrendsPeriodDates {
  readonly periodStart: string;
  readonly periodEnd: string;
}

export type TrendsDisplayColumn<T extends TrendsPeriodDates> =
  | { readonly kind: "period"; readonly period: T; readonly index: number }
  | { readonly kind: "gap"; readonly key: string };

// Working weeks leave the weekend uncovered; only a whole missing week is a gap.
const MIN_MISSING_DAYS = 7;
// `Date.getUTCDay` of the day a week starts on.
const MONDAY = 1;

function utcDay(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00.000Z`);
}

function daysBetween(earlier: string, later: string): number {
  return Math.round((utcDay(later) - utcDay(earlier)) / MS_PER_DAY);
}

function chronologicalColumns<T extends TrendsPeriodDates>(
  periods: readonly T[],
): TrendsDisplayColumn<T>[] {
  return periods.flatMap((period, index) => {
    const previous = periods[index - 1];
    const entry: TrendsDisplayColumn<T> = { kind: "period", period, index };
    if (previous === undefined) return [entry];
    const missingDays = daysBetween(previous.periodEnd, period.periodStart) - 1;
    if (missingDays < MIN_MISSING_DAYS) return [entry];
    const gap: TrendsDisplayColumn<T> = {
      kind: "gap",
      key: `gap-${previous.periodEnd}-${period.periodStart}`,
    };
    return [gap, entry];
  });
}

// The current week is not due yet, so only the days before it can be missing.
function trailingGap(lastEnd: string, today: string): { kind: "gap"; key: string } | null {
  const sinceMonday =
    (new Date(utcDay(today)).getUTCDay() + DAYS_PER_WEEK - MONDAY) % DAYS_PER_WEEK;
  const missingDays = daysBetween(lastEnd, today) - 1 - sinceMonday;
  return missingDays < MIN_MISSING_DAYS ? null : { kind: "gap", key: `gap-${lastEnd}-${today}` };
}

// API periods arrive oldest first; the tables show the newest week on the left
// with a gap column wherever published periods leave a week uncovered. `today`
// (YYYY-MM-DD) also marks the weeks missed since the last publication.
export function buildTrendsDisplayColumns<T extends TrendsPeriodDates>(
  periods: readonly T[],
  today?: string,
): TrendsDisplayColumn<T>[] {
  const columns = chronologicalColumns(periods);
  const latest = periods.at(-1);
  const gap = latest && today ? trailingGap(latest.periodEnd, today) : null;
  return (gap ? [...columns, gap] : columns).toReversed();
}
