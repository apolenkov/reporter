import { describe, expect, it } from "vitest";

import {
  deriveTrendsWindow,
  trendsRangeParamValue,
  trendsWindowRangeFromParam,
} from "./trends-window";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

describe("deriveTrendsWindow", () => {
  it("takes a dashboard end date as a UTC calendar label in either range", () => {
    const now = new Date("2026-01-02T02:00:00Z");
    expect(
      deriveTrendsWindow(now, "America/New_York", { range: "year", periodTo: "2024-02-29" }),
    ).toEqual({
      periodFrom: "2023-02-28",
      periodTo: "2024-02-29",
    });
    expect(
      deriveTrendsWindow(now, "America/New_York", { range: "weeks", periodTo: "2025-02-29" }),
    ).toEqual(deriveTrendsWindow(now, "America/New_York"));
  });
  it("defaults to a rolling 12 weeks ending on the anchor", () => {
    expect(deriveTrendsWindow(new Date("2026-06-14T00:00:00Z"), "UTC")).toEqual({
      periodFrom: "2026-03-22",
      periodTo: "2026-06-14",
    });
  });

  it("spans exactly 12 months back when the year range is chosen", () => {
    expect(deriveTrendsWindow(new Date("2026-06-14T00:00:00Z"), "UTC", "year")).toEqual({
      periodFrom: "2025-06-14",
      periodTo: "2026-06-14",
    });
  });

  it("handles a year boundary in both ranges", () => {
    expect(deriveTrendsWindow(new Date("2027-01-10T00:00:00Z"), "UTC")).toEqual({
      periodFrom: "2026-10-18",
      periodTo: "2027-01-10",
    });
    expect(deriveTrendsWindow(new Date("2027-03-15T00:00:00Z"), "UTC", "year")).toEqual({
      periodFrom: "2026-03-15",
      periodTo: "2027-03-15",
    });
  });

  it("clamps a leap-day anchor to the prior year's Feb 28 instead of overflowing to Mar 1", () => {
    const window = deriveTrendsWindow(new Date("2028-02-29T12:00:00.000Z"), "UTC", "year");

    expect(window.periodFrom).toBe("2027-02-28");
    expect(window.periodTo).toBe("2028-02-29");
  });

  it.each([
    ["weeks", "2026-10-01"],
    ["year", "2025-12-24"],
  ] as const)("ends the %s window on the organization's day, not the UTC one", (range, from) => {
    // 01:30 on Dec 24 in Moscow while UTC still reads Dec 23.
    const now = new Date("2026-12-23T22:30:00.000Z");

    expect(deriveTrendsWindow(now, "Europe/Moscow", range)).toEqual({
      periodFrom: from,
      periodTo: "2026-12-24",
    });
  });

  it("emits YYYY-MM-DD strings the analytics queries expect", () => {
    const window = deriveTrendsWindow(new Date("2026-01-05T12:34:56Z"), "UTC");

    expect(window.periodFrom).toMatch(DATE_ONLY);
    expect(window.periodTo).toMatch(DATE_ONLY);
    expect(window).toEqual({
      periodFrom: "2025-10-13",
      periodTo: "2026-01-05",
    });
  });
});

describe("trends window address value", () => {
  it("reads the year choice and falls back to 12 weeks otherwise", () => {
    expect(trendsWindowRangeFromParam("year")).toBe("year");
    expect(trendsWindowRangeFromParam(null)).toBe("weeks");
    expect(trendsWindowRangeFromParam("weeks")).toBe("weeks");
    expect(trendsWindowRangeFromParam("other")).toBe("weeks");
  });

  it("writes only the year choice into the address", () => {
    expect(trendsRangeParamValue("year")).toBe("year");
    expect(trendsRangeParamValue("weeks")).toBeNull();
  });
});

it("uses the local Sunday as the limit even when UTC has reached Monday", () => {
  const now = new Date("2026-01-05T02:00:00Z");
  const zone = "America/New_York";
  const options = { range: "year", periodTo: "2026-01-05" } as const;
  expect(deriveTrendsWindow(now, zone, options)).toEqual(deriveTrendsWindow(now, zone, "year"));
  expect(deriveTrendsWindow(now, "UTC", { range: "year", periodTo: "2026-01-11" }).periodTo).toBe(
    "2026-01-11",
  );
});

it("keeps the Sunday of an early publication across a year boundary", () => {
  const now = new Date("2025-12-31T12:00:00Z");
  expect(deriveTrendsWindow(now, "UTC", { range: "weeks", periodTo: "2026-01-04" }).periodTo).toBe(
    "2026-01-04",
  );
  expect(deriveTrendsWindow(now, "UTC", { range: "weeks", periodTo: "2026-01-05" })).toEqual(
    deriveTrendsWindow(now, "UTC"),
  );
});
