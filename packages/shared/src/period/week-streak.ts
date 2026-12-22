import { DAYS_PER_WEEK, MS_PER_DAY } from "../time.js";

// 1970-01-05, the first Monday after the epoch.
const FIRST_MONDAY_EPOCH_DAY = 4;

/** One reporting period as the streak reads it. */
export interface StreakPeriod {
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly completed: boolean;
}

function calendarWeek(date: Date): number {
  const epochDay = Math.floor(date.getTime() / MS_PER_DAY);
  return Math.floor((epochDay - FIRST_MONDAY_EPOCH_DAY) / DAYS_PER_WEEK);
}

/**
 * How many completed periods run back to back from the newest one. A calendar
 * week without a period ends the run, as does a period that is not completed.
 * Expects the newest period first, archived periods included.
 */
export function countCompletedWeekStreak(periods: readonly StreakPeriod[]): number {
  const end = periods.findIndex(({ periodEnd, completed }, index) => {
    const newer = periods[index - 1];
    const skipsAWeek =
      newer !== undefined && calendarWeek(newer.periodStart) - calendarWeek(periodEnd) > 1;
    return !completed || skipsAWeek;
  });
  return end === -1 ? periods.length : end;
}
