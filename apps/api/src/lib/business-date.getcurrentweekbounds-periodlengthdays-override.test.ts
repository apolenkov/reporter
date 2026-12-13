import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import { computeDeadline, getCurrentWeekBounds } from "./business-date";

// Helper: build a UTC `Date` from an ISO wall-clock string interpreted in the
// given IANA zone, so assertions read in local-time intent rather than
// pre-shifted UTC strings.
function inZone(iso: string, tz: string): Date {
  const dt = DateTime.fromISO(iso, { zone: tz });
  if (!dt.isValid) {
    throw new Error(`test helper: invalid ${iso} @ ${tz}: ${dt.invalidReason}`);
  }
  return dt.toJSDate();
}
const TZ_NYC = "America/New_York";

describe("getCurrentWeekBounds — periodLengthDays override", () => {
  it.each([0, -1, 1.5])(
    "rejects non-positive and non-integer length %s",
    (periodLengthDays) => {
      expect(() =>
        getCurrentWeekBounds(
          new Date("2026-04-30T09:00:00.000Z"),
          periodLengthDays,
        ),
      ).toThrow(
        `business-date: periodLengthDays must be a positive integer (got ${periodLengthDays})`,
      );
    },
  );

  it("computes periodEnd = periodStart + (length - 1) days at 23:59:59.999 UTC for length=14", () => {
    // Thursday 2026-04-30 — Monday anchor is 2026-04-27, +13 days = 2026-05-10.
    const thu = new Date("2026-04-30T09:00:00.000Z");
    const { periodStart, periodEnd } = getCurrentWeekBounds(thu, 14);

    expect(periodStart.toISOString()).toBe("2026-04-27T00:00:00.000Z");
    expect(periodEnd.toISOString()).toBe("2026-05-10T23:59:59.999Z");
  });

  it("falls back to length=7 when no override is passed (Mon-Sun default)", () => {
    const thu = new Date("2026-04-30T09:00:00.000Z");
    const { periodEnd } = getCurrentWeekBounds(thu);

    // No override → Sunday 2026-05-03 (Monday + 6 days).
    expect(periodEnd.toISOString()).toBe("2026-05-03T23:59:59.999Z");
  });

  it("collapses to single-day period when length=1 (degenerate but valid)", () => {
    const thu = new Date("2026-04-30T09:00:00.000Z");
    const { periodStart, periodEnd } = getCurrentWeekBounds(thu, 1);

    expect(periodStart.toISOString()).toBe("2026-04-27T00:00:00.000Z");
    // Monday + 0 days = same Monday, end-of-day.
    expect(periodEnd.toISOString()).toBe("2026-04-27T23:59:59.999Z");
  });
});

describe("business-date: computeDeadline DST gap and fold", () => {
  // America/New_York 2026: spring-forward Sun 03-08 (02:00→03:00), fall-back Sun 11-01 (02:00→01:00).
  const schedule = (hour: number, minute: number) => ({
    workingDays: "mon-sun" as const,
    timezone: TZ_NYC,
    deadlineTime: { hour, minute },
  });
  // Two period starts on the same Monday, with different clock times: computeDeadline
  // "discards the hour of periodStart", so both must give the same deadline.
  const FOLD_STARTS = [
    inZone("2026-10-26T00:10:00", TZ_NYC),
    inZone("2026-10-26T09:00:00", TZ_NYC),
  ];
  const GAP_STARTS = [
    inZone("2026-03-02T00:10:00", TZ_NYC),
    inZone("2026-03-02T09:00:00", TZ_NYC),
  ];

  it("resolves an ambiguous fold time independently of periodStart's clock time", () => {
    const [early, late] = FOLD_STARTS.map((start) =>
      computeDeadline(start, 6, schedule(1, 30)),
    );

    expect(early?.toISOString()).toBe(late?.toISOString());
  });

  it("resolves an ambiguous fold time to its earlier occurrence (01:30 EDT)", () => {
    // Policy P-fold = earlier occurrence: the deadline passes the first time the clock reads it.
    for (const start of FOLD_STARTS) {
      expect(computeDeadline(start, 6, schedule(1, 30)).toISOString()).toBe(
        "2026-11-01T05:30:00.000Z",
      );
    }
  });

  it("moves a nonexistent gap time forward by the gap length (02:30 → 03:30 EDT)", () => {
    // Policy P-gap = shift forward (current Luxon behavior), pinned so it stays explicit.
    for (const start of GAP_STARTS) {
      expect(computeDeadline(start, 6, schedule(2, 30)).toISOString()).toBe(
        "2026-03-08T07:30:00.000Z",
      );
    }
  });
});
