import { describe, expect, it } from "vitest";

import {
  formatOrganizationClock,
  formatOrganizationDate,
  formatOrganizationMoment,
  formatOrganizationMomentWithYear,
  fromOrganizationWallClock,
  organizationZoneLabel,
  toOrganizationWallClock,
} from "./organization-time.js";

const MOSCOW = "Europe/Moscow";
const BERLIN = "Europe/Berlin";

describe("formatOrganizationMoment", () => {
  it("names the weekday, the time and the zone", () => {
    const deadline = new Date("2026-12-25T15:00:00.000Z");

    expect(formatOrganizationMoment(deadline, MOSCOW, "ru")).toBe("пт, 25 дек., 18:00 МСК");
    expect(formatOrganizationMoment(deadline, MOSCOW, "en")).toBe("Fri, Dec 25, 6:00 PM MSK");
  });

  it("names the calendar day on the organization's clock", () => {
    const lateEvening = new Date("2026-12-31T21:30:00.000Z");

    expect(formatOrganizationDate(lateEvening, MOSCOW, "ru")).toBe("1 янв.");
    expect(formatOrganizationDate(lateEvening, "UTC", "en")).toBe("Dec 31");
  });

  it("moves to the organization's day and year after its midnight", () => {
    const lateEvening = new Date("2026-12-31T21:30:00.000Z");

    expect(formatOrganizationMoment(lateEvening, MOSCOW, "ru")).toBe("пт, 1 янв., 00:30 МСК");
    expect(formatOrganizationMoment(lateEvening, "UTC", "ru")).toBe("чт, 31 дек., 21:30 UTC");
  });
});

describe("formatOrganizationClock", () => {
  it("shows the clock with its zone label in both locales", () => {
    const moment = new Date("2026-12-25T15:00:00.000Z");

    expect(formatOrganizationClock(moment, MOSCOW, "ru")).toBe("18:00 МСК");
    expect(formatOrganizationClock(moment, MOSCOW, "en")).toBe("6:00 PM MSK");
    expect(formatOrganizationClock(moment, BERLIN, "en")).toBe("4:00 PM UTC+1");
  });
});

describe("formatOrganizationMomentWithYear", () => {
  const now = new Date("2026-12-23T09:00:00.000Z");

  it("omits the year in the current organization year", () => {
    const moment = new Date("2026-12-23T06:59:00.000Z");

    expect(formatOrganizationMomentWithYear(moment, MOSCOW, { locale: "ru", now })).toBe(
      "ср, 23 дек., 09:59 МСК",
    );
    expect(formatOrganizationMomentWithYear(moment, MOSCOW, { locale: "en", now })).toBe(
      "Wed, Dec 23, 9:59 AM MSK",
    );
  });

  it("adds the year when the organization day or year differs from UTC", () => {
    const boundary = new Date("2026-12-31T22:30:00.000Z");
    const beforeMidnight = new Date("2026-12-31T12:00:00.000Z");

    expect(
      formatOrganizationMomentWithYear(boundary, MOSCOW, { locale: "ru", now: beforeMidnight }),
    ).toBe("пт, 1 янв. 2027 г., 01:30 МСК");
    expect(
      formatOrganizationMomentWithYear(boundary, "UTC", { locale: "ru", now: beforeMidnight }),
    ).toBe("чт, 31 дек., 22:30 UTC");
  });

  it("shows the year of a past moment", () => {
    const past = new Date("2025-03-05T06:59:00.000Z");

    expect(formatOrganizationMomentWithYear(past, MOSCOW, { locale: "ru", now })).toBe(
      "ср, 5 мар. 2025 г., 09:59 МСК",
    );
    expect(formatOrganizationMomentWithYear(past, MOSCOW, { locale: "en", now })).toBe(
      "Wed, Mar 5, 2025, 9:59 AM MSK",
    );
  });
});

describe("organizationZoneLabel", () => {
  it.each([
    ["Asia/Yekaterinburg", "UTC+5"],
    ["Asia/Kolkata", "UTC+5:30"],
    ["America/New_York", "UTC-5"],
    ["Europe/London", "UTC"],
    ["UTC", "UTC"],
  ])("labels %s in winter as %s", (timeZone, label) => {
    expect(organizationZoneLabel(timeZone, new Date("2026-12-25T15:00:00.000Z"), "en")).toBe(label);
  });

  it("follows daylight saving time", () => {
    expect(organizationZoneLabel(BERLIN, new Date("2026-07-01T12:00:00.000Z"), "en")).toBe("UTC+2");
    expect(organizationZoneLabel(BERLIN, new Date("2026-12-01T12:00:00.000Z"), "en")).toBe("UTC+1");
  });
});

describe("organization wall clock", () => {
  it.each([
    [MOSCOW, "2026-12-25T18:00", "2026-12-25T15:00:00.000Z"],
    [MOSCOW, "2027-01-01T00:30", "2026-12-31T21:30:00.000Z"],
    ["America/New_York", "2026-12-31T23:30", "2027-01-01T04:30:00.000Z"],
    ["UTC", "2026-12-31T23:59", "2026-12-31T23:59:00.000Z"],
  ])("reads and writes one moment in %s at %s", (timeZone, wallClock, iso) => {
    expect(fromOrganizationWallClock(wallClock, timeZone).toISOString()).toBe(iso);
    expect(toOrganizationWallClock(new Date(iso), timeZone)).toBe(wallClock);
  });

  it("moves a skipped time forward and takes the first of a repeated one", () => {
    expect(fromOrganizationWallClock("2026-03-29T02:30", BERLIN).toISOString()).toBe(
      "2026-03-29T01:30:00.000Z",
    );
    expect(fromOrganizationWallClock("2026-10-25T02:30", BERLIN).toISOString()).toBe(
      "2026-10-25T00:30:00.000Z",
    );
  });

  it("gives an invalid date for an unparseable value", () => {
    expect(fromOrganizationWallClock("not-a-date", MOSCOW).getTime()).toBeNaN();
  });
});
