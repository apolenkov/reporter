import {
  DAYS_PER_WEEK,
  HOURS_PER_DAY,
  MINUTES_PER_HOUR,
  MS_PER_SECOND,
  SECONDS_PER_MINUTE,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import {
  formatDateTime,
  formatDateWithYear,
  formatPeriodLabel,
  formatPeriodRange,
  formatRecentMoment,
  formatRelativePast,
  formatStoredWeekLabel,
  formatTimestampShort,
  formatWeekLabel,
  joinPeriodLabel,
  type RelativePastVariant,
  toIsoDateString,
} from "./format-date";

const NOW = new Date("2026-04-20T12:00:00.000Z");

const ago = (seconds: number): Date => new Date(NOW.getTime() - seconds * MS_PER_SECOND);

describe("formatDateTime", () => {
  it("uses the English locale's medium date and short time format in the given zone", () => {
    const date = new Date("2026-04-20T12:30:00.000Z");
    const expected = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Moscow",
    }).format(date);

    expect(formatDateTime(date, "en", "Europe/Moscow")).toBe(expected);
    expect(formatDateTime(date, "en", "Europe/Moscow")).toMatch(/Apr 20, 2026/);
  });

  it.each([null, undefined] as const)("renders a missing timestamp as an em dash (%s)", (date) => {
    expect(formatDateTime(date, "en", "Europe/Moscow")).toBe("—");
  });

  it("preserves an invalid Date as the platform's invalid-date label", () => {
    expect(formatDateTime(new Date("invalid"), "en", "Europe/Moscow")).toBe("Invalid Date");
  });
});

describe("formatRecentMoment", () => {
  it("uses the organization day at a UTC date boundary, not the host clock", () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      const now = new Date("2026-12-24T01:30:00.000Z");
      const sameOrganizationDay = new Date("2026-12-23T22:30:00.000Z");
      const previousOrganizationDay = new Date("2026-12-23T20:30:00.000Z");

      expect(
        formatRecentMoment(sameOrganizationDay.getTime(), "en", { timeZone: "Europe/Moscow", now }),
      ).toBe("1:30 AM MSK");
      expect(
        formatRecentMoment(previousOrganizationDay.getTime(), "en", {
          timeZone: "Europe/Moscow",
          now,
        }),
      ).toMatch(/Wed, Dec 23, 11:30 PM MSK/);
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  it("shows the year for an earlier organization year in Russian", () => {
    const now = new Date("2026-12-23T09:00:00.000Z");
    const pastYear = new Date("2025-12-30T21:30:00.000Z");

    expect(formatRecentMoment(pastYear.getTime(), "ru", { timeZone: "Europe/Moscow", now })).toBe(
      "ср, 31 дек. 2025 г., 00:30 МСК",
    );
  });
});

describe("formatTimestampShort and formatDateWithYear", () => {
  const date = new Date("2026-07-05T23:30:00.000Z");

  it("uses UTC calendar parts for a date-only label", () => {
    expect(formatTimestampShort(date)).toBe("Jul 5");
  });

  it("adds the UTC year without shifting the day", () => {
    expect(formatDateWithYear(date)).toBe("Jul 5, 2026");
  });
});

describe("formatWeekLabel", () => {
  it("keeps an ISO boundary date in week 1", () => {
    expect(formatWeekLabel("2025-12-29T00:00:00.000Z")).toBe("Week 1");
  });
});

describe("formatStoredWeekLabel", () => {
  const week52 = "2026-12-21T00:00:00.000Z";

  it("localizes an untouched English default for the active language", () => {
    expect(formatStoredWeekLabel(week52, "Week 52", "ru")).toBe("Неделя 52");
    expect(formatStoredWeekLabel(week52, "Week 52", "en")).toBe("Week 52");
  });

  it("keeps a person's own period name", () => {
    expect(formatStoredWeekLabel(week52, "Sprint 12", "ru")).toBe("Sprint 12");
    expect(formatStoredWeekLabel(week52, "Sprint 12", "en")).toBe("Sprint 12");
  });

  it("formats the week when no stored label exists", () => {
    expect(formatStoredWeekLabel(week52, null, "ru")).toBe("Неделя 52");
    expect(formatStoredWeekLabel(week52, undefined, "en")).toBe("Week 52");
  });
});

describe("formatPeriodRange", () => {
  it.each([
    [null, new Date("2026-04-20T00:00:00.000Z")],
    [new Date("2026-04-20T00:00:00.000Z"), undefined],
  ] as const)("renders an incomplete range as an em dash", (start, end) => {
    expect(formatPeriodRange(start, end)).toBe("—");
  });

  it("formats same-month and cross-month ranges from UTC dates", () => {
    expect(
      formatPeriodRange(new Date("2026-04-14T23:30:00.000Z"), new Date("2026-04-20T00:30:00.000Z")),
    ).toBe("Apr 14–20");
    expect(
      formatPeriodRange(new Date("2026-04-30T23:30:00.000Z"), new Date("2026-05-01T00:30:00.000Z")),
    ).toBe("Apr 30–May 1");
  });

  it("shows each day with its own month in a Russian range across two months", () => {
    expect(
      formatPeriodRange(
        new Date("2026-05-25T00:00:00.000Z"),
        new Date("2026-06-01T00:00:00.000Z"),
        "ru",
      ),
    ).toBe("25 мая — 1 июн.");
  });
});

describe("formatPeriodLabel", () => {
  it("combines the ISO week and UTC range", () => {
    expect(
      formatPeriodLabel(new Date("2026-04-14T00:00:00.000Z"), new Date("2026-04-20T00:00:00.000Z")),
    ).toBe("Week 16, Apr 14–20, 2026");
  });

  it("renders an incomplete period as unavailable", () => {
    expect(formatPeriodLabel(null, new Date("2026-04-20T00:00:00.000Z"))).toBe(
      "Period unavailable",
    );
  });
});

describe("joinPeriodLabel", () => {
  it("trims and joins both labels", () => {
    expect(joinPeriodLabel(" Week 16 ", " Apr 14–20, 2026 ")).toBe("Week 16, Apr 14–20, 2026");
  });

  it.each([
    ["Week 16", null, "Week 16"],
    [undefined, "Apr 14–20, 2026", "Apr 14–20, 2026"],
    ["  ", "\t", "Period unavailable"],
  ] as const)("handles a missing side (%s, %s)", (week, range, expected) => {
    expect(joinPeriodLabel(week, range)).toBe(expected);
  });
});

describe("formatRelativePast", () => {
  it.each<{
    variant: RelativePastVariant;
    seconds: number;
    expected: string;
  }>([
    { variant: "compact", seconds: 59, expected: "just now" },
    { variant: "compact", seconds: 60, expected: "1 min ago" },
    { variant: "compact", seconds: 60 * 60, expected: "1h ago" },
    { variant: "compact", seconds: 5 * 60 * 60, expected: "5h ago" },
    { variant: "compact", seconds: 24 * 60 * 60, expected: "Apr 19" },
    { variant: "long", seconds: 59, expected: "just now" },
    { variant: "long", seconds: 60, expected: "1 min ago" },
    { variant: "long", seconds: 60 * 60, expected: "1 hour ago" },
    { variant: "long", seconds: 5 * 60 * 60, expected: "5 hours ago" },
    { variant: "long", seconds: 24 * 60 * 60, expected: "Apr 19" },
    { variant: "activity", seconds: 29, expected: "just now" },
    { variant: "activity", seconds: 30, expected: "30s ago" },
    { variant: "activity", seconds: 60, expected: "1 min ago" },
    { variant: "activity", seconds: 60 * 60, expected: "1h ago" },
    { variant: "activity", seconds: 24 * 60 * 60, expected: "1d ago" },
  ])("formats $variant at $seconds seconds", ({ variant, seconds, expected }) => {
    expect(formatRelativePast(ago(seconds), { now: NOW, timeZone: "UTC", variant })).toBe(expected);
  });

  it("uses the activity date fallback after a week", () => {
    const date = ago(DAYS_PER_WEEK * HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE);
    expect(formatRelativePast(date, { now: NOW, timeZone: "UTC", variant: "activity" })).toBe(
      "4/13/2026",
    );
  });

  // 22:30 UTC on 18 April is already 19 April in Moscow and still 18 April in New York.
  it.each([
    ["compact", "Apr 19"],
    ["long", "Apr 19"],
  ] as const)("names the organization's date in the %s variant", (variant, expected) => {
    const date = new Date("2026-04-18T22:30:00.000Z");

    expect(formatRelativePast(date, { now: NOW, timeZone: "Europe/Moscow", variant })).toBe(
      expected,
    );
  });

  it("uses the organization's date for the activity date fallback", () => {
    const date = new Date("2026-04-12T23:30:00.000Z");

    expect(
      formatRelativePast(date, { now: NOW, timeZone: "Europe/Moscow", variant: "activity" }),
    ).toBe("4/13/2026");
  });

  // Moscow: 18 April 23:00 to 20 April 00:30. UTC and New York see one day between.
  it("counts days on the organization's calendar, not the browser's or UTC", () => {
    vi.stubEnv("TZ", "America/New_York");
    const date = new Date("2026-04-18T20:00:00.000Z");
    const now = new Date("2026-04-19T21:30:00.000Z");

    expect(formatRelativePast(date, { now, timeZone: "Europe/Moscow", variant: "activity" })).toBe(
      "2d ago",
    );
    vi.unstubAllEnvs();
  });

  it("reads 24 hours inside a lengthened day as one day ago", () => {
    const date = new Date("2026-10-24T22:05:00.000Z");
    const now = new Date("2026-10-25T22:10:00.000Z");

    expect(formatRelativePast(date, { now, timeZone: "Europe/Berlin", variant: "activity" })).toBe(
      "1d ago",
    );
  });

  it("clamps future timestamps to just now", () => {
    const later = new Date(NOW.getTime() + MS_PER_SECOND);
    expect(formatRelativePast(later, { now: NOW, timeZone: "UTC" })).toBe("just now");
  });
});

describe("toIsoDateString", () => {
  it("returns the ISO date-only prefix", () => {
    expect(toIsoDateString(new Date("2026-04-20T12:00:00.000Z"))).toBe("2026-04-20");
  });

  // The day is read in UTC, so a UTC+N runner must not roll it forward.
  it("anchors the day to UTC, not the runner's timezone", () => {
    expect(toIsoDateString(new Date("2026-07-05T23:30:00.000Z"))).toBe("2026-07-05");
    expect(toIsoDateString(new Date("2026-07-06T00:30:00.000Z"))).toBe("2026-07-06");
  });
});
