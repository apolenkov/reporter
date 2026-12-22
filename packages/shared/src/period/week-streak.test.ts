import { describe, expect, it } from "vitest";

import { countCompletedWeekStreak, type StreakPeriod } from "./week-streak.js";

const week = (monday: string, sunday: string, completed = true): StreakPeriod => ({
  periodStart: new Date(`${monday}T00:00:00.000Z`),
  periodEnd: new Date(`${sunday}T23:59:59.999Z`),
  completed,
});
const week52 = week("2026-12-21", "2026-12-27");
const week51 = week("2026-12-14", "2026-12-20");
const week50 = week("2026-12-07", "2026-12-13");
const week47 = week("2026-11-16", "2026-11-22");

describe("countCompletedWeekStreak", () => {
  it("counts weeks that follow each other", () => {
    expect(countCompletedWeekStreak([week52, week51, week50])).toBe(3);
  });

  it("ends the run at a calendar week without a period", () => {
    expect(countCompletedWeekStreak([week51, week50, week47])).toBe(2);
    expect(countCompletedWeekStreak([week52, week50])).toBe(1);
  });

  it("ends the run at a period that is not completed", () => {
    const draft = { ...week51, completed: false };
    expect(countCompletedWeekStreak([week52, draft, week50])).toBe(1);
    expect(countCompletedWeekStreak([{ ...week52, completed: false }, week51])).toBe(0);
  });

  it("runs across the turn of the year", () => {
    const week1 = week("2027-01-04", "2027-01-10");
    const week53 = week("2026-12-28", "2027-01-03");
    expect(countCompletedWeekStreak([week1, week53, week52])).toBe(3);
  });

  it("joins shortened and two-week periods that leave no week out", () => {
    const shortened = week("2026-12-22", "2026-12-25");
    const twoWeeks = week("2026-12-07", "2026-12-20");
    expect(countCompletedWeekStreak([shortened, twoWeeks])).toBe(2);
  });

  it("is zero without history", () => {
    expect(countCompletedWeekStreak([])).toBe(0);
  });
});
