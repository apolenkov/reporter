import { describe, expect, it } from "vitest";

import { computeDeadlineError, nextMonday } from "./periods-tab-dialog-helpers";

describe("computeDeadlineError", () => {
  it("accepts a deadline inside the period bounds", () => {
    expect(
      computeDeadlineError({
        deadline: "2026-10-10T12:00",
        periodStart: "2026-10-05",
        periodEnd: "2026-10-18",
        timeZone: "Europe/Moscow",
      }),
    ).toBeNull();
  });

  it("rejects a deadline before period start", () => {
    expect(
      computeDeadlineError({
        deadline: "2026-10-01T09:00",
        periodStart: "2026-10-05",
        periodEnd: "2026-10-18",
        timeZone: "Europe/Moscow",
      }),
    ).toBe("Deadline cannot be before period start.");
  });

  it("rejects a deadline after period end", () => {
    expect(
      computeDeadlineError({
        deadline: "2026-10-20T09:00",
        periodStart: "2026-10-05",
        periodEnd: "2026-10-18",
        timeZone: "Europe/Moscow",
      }),
    ).toBe("Deadline cannot be after period end.");
  });

  // 01:00 in Moscow on the first day is still the day before in UTC, and
  // 23:30 in New York on the last day is already the day after.
  it.each([
    ["Europe/Moscow", "2026-10-05T01:00"],
    ["America/New_York", "2026-10-18T23:30"],
  ])("accepts an edge day on the organization's clock in %s", (timeZone, deadline) => {
    expect(
      computeDeadlineError({
        deadline,
        periodStart: "2026-10-05",
        periodEnd: "2026-10-18",
        timeZone,
      }),
    ).toBeNull();
  });

  it("rejects an unparseable deadline instead of NaN-past-the-bounds", () => {
    expect(
      computeDeadlineError({
        deadline: "not-a-date",
        periodStart: "2026-10-05",
        periodEnd: "2026-10-18",
        timeZone: "Europe/Moscow",
      }),
    ).toBe("Enter a valid deadline.");
  });
});

describe("nextMonday", () => {
  it("keeps a Monday date on the same day", () => {
    expect(nextMonday(new Date("2026-10-05T12:00:00.000Z"), "UTC")).toBe("2026-10-05");
  });

  it("rolls a midweek date to the following Monday", () => {
    expect(nextMonday(new Date("2026-10-07T12:00:00.000Z"), "UTC")).toBe("2026-10-12");
  });

  it.each([
    // Monday in UTC, already Tuesday in Moscow.
    ["2026-12-21T22:30:00.000Z", "Europe/Moscow", "2026-12-28"],
    // Tuesday in UTC, still Monday in New York.
    ["2026-12-22T02:00:00.000Z", "America/New_York", "2026-12-21"],
  ])("takes the day of %s on the %s calendar", (moment, timeZone, monday) => {
    expect(nextMonday(new Date(moment), timeZone)).toBe(monday);
  });
});
