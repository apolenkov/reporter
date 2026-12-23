import type { WorkingDays } from "@weeklyreport/shared";
import { DAYS_PER_WEEK } from "@weeklyreport/shared";
import { DateTime } from "luxon";

// Luxon wall-clock days via setZone — not 24h steps — so DST is correct
// from a UTC Date. WorkingDays policy is mon-fri | mon-sat | mon-sun.

// Iteration budget for business-day walks: ~10 years of daily steps.
const MAX_ITER_YEARS = 10;
const MAX_DAYS_PER_YEAR = 366;
const MAX_ITER = MAX_DAYS_PER_YEAR * MAX_ITER_YEARS;

// Luxon weekday numbers (1 = Monday … 7 = Sunday).
const MONDAY = 1;
const TUESDAY = 2;
const WEDNESDAY = 3;
const THURSDAY = 4;
const FRIDAY = 5;
const SATURDAY = 6;
const SUNDAY = 7;

const DEADLINE_TIME_PATTERN = /^(?<hour>[01]\d|2[0-3]):(?<minute>[0-5]\d)$/;

export interface DeadlineTime {
  readonly hour: number;
  readonly minute: number;
}

export function parseDeadlineTime(value: string): DeadlineTime {
  const match = DEADLINE_TIME_PATTERN.exec(value);
  if (!match?.groups) {
    throw new Error(`business-date: deadlineTime must use HH:MM (got ${JSON.stringify(value)})`);
  }
  return {
    hour: Number(match.groups.hour),
    minute: Number(match.groups.minute),
  };
}

function workingDaySet(wd: WorkingDays): ReadonlySet<number> {
  switch (wd) {
    case "mon-fri":
      return new Set([MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY]);
    case "mon-sat":
      return new Set([MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY]);
    case "mon-sun":
      return new Set([MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY]);
  }
}

function startDateTime(date: Date, tz: string): DateTime {
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`business-date: input date must be valid (got ${String(date)})`);
  }
  const dt = DateTime.fromJSDate(date).setZone(tz);
  if (!dt.isValid) {
    throw new Error(`business-date: invalid timezone "${tz}"`);
  }
  return dt;
}

export interface BusinessCalendar {
  readonly workingDays: WorkingDays;
  readonly timezone: string;
}

// n is a non-zero integer here; undefined means the iteration budget ran out.
function findNthBusinessDay(
  origin: DateTime,
  n: number,
  workingDays: WorkingDays,
): DateTime | undefined {
  const weekdays = workingDaySet(workingDays);
  const step = Math.sign(n);
  const walk = { offset: 0, remaining: Math.abs(n) };
  while (walk.offset < MAX_ITER) {
    walk.offset += 1;
    // Anchor each offset to the original time so a DST gap cannot shift later days.
    const candidate = origin.plus({ days: step * walk.offset });
    if (weekdays.has(candidate.weekday)) walk.remaining -= 1;
    if (walk.remaining === 0) return candidate;
  }
  return undefined;
}

// n=0 is as-is (no snap).
// n≠0 walks strictly forward/back by |n| business days.
export function addBusinessDays(date: Date, n: number, calendar: BusinessCalendar): Date {
  const { workingDays, timezone } = calendar;
  const dt = startDateTime(date, timezone);
  if (n === 0) return dt.toJSDate();
  if (!Number.isInteger(n)) {
    throw new TypeError(`business-date: n must be a finite integer (got ${n})`);
  }

  const found = findNthBusinessDay(dt, n, workingDays);
  if (!found) {
    throw new Error(
      `business-date: addBusinessDays exceeded iteration budget (n=${n}, wd=${workingDays})`,
    );
  }
  return found.toJSDate();
}

// Discards periodStart clock time and applies an explicit wall-clock time in tz.
// deadlineTime is required: the 18:00 product default lives in period settings
// (AppSettings.deadlineTime), not here — a generic helper must not embed it.
export function computeDeadline(
  periodStart: Date,
  deadlineDays: number,
  schedule: {
    readonly workingDays: WorkingDays;
    readonly timezone: string;
    readonly deadlineTime: DeadlineTime;
  },
): Date {
  const { workingDays, timezone, deadlineTime } = schedule;
  const shifted = addBusinessDays(periodStart, deadlineDays, { workingDays, timezone });
  const dt = DateTime.fromJSDate(shifted).setZone(timezone);
  const resolved = dt.set({ ...deadlineTime, second: 0, millisecond: 0 });
  // Temporal "compatible": a gap time is already moved forward by set(); an
  // ambiguous (fold) time takes the earlier occurrence, whatever offset
  // periodStart's own clock time happened to carry.
  const [earlier] = resolved.getPossibleOffsets().toSorted((a, b) => a.toMillis() - b.toMillis());
  return (earlier ?? resolved).toJSDate();
}

// The explicit utc zone — not the host clock — anchors the Monday
// (scheduler-critical); luxon's ISO week already starts on Monday.
// Optional periodLengthDays ends at Monday+(length-1); default is Mon–Sun.
export function getCurrentWeekBounds(
  date: Date = new Date(),
  periodLengthDays = DAYS_PER_WEEK,
): {
  periodStart: Date;
  periodEnd: Date;
} {
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`business-date: input date must be valid (got ${String(date)})`);
  }
  if (!Number.isInteger(periodLengthDays) || periodLengthDays <= 0) {
    throw new Error(
      `business-date: periodLengthDays must be a positive integer (got ${periodLengthDays})`,
    );
  }
  const monday = DateTime.fromJSDate(date, { zone: "utc" }).startOf("week");

  return {
    periodStart: monday.toJSDate(),
    periodEnd: monday
      .plus({ days: periodLengthDays - 1 })
      .endOf("day")
      .toJSDate(),
  };
}
