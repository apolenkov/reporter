import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LOCALES } from "../config";
import { createFormatterFor } from "../translate";

// 16 December 23:30 UTC is already 17 December 01:30 for the reader.
const LATE_EVENING_UTC = new Date("2026-12-16T23:30:00.000Z");
const initialTimeZone = process.env.TZ;

describe("formatting does not follow the reader's clock", () => {
  beforeEach(() => {
    process.env.TZ = "Asia/Jerusalem";
  });

  afterEach(() => {
    if (initialTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = initialTimeZone;
  });

  it.each(LOCALES)("keeps a calendar date in UTC by default in %s", (locale) => {
    const text = createFormatterFor(locale).dateTime(LATE_EVENING_UTC, {
      day: "numeric",
      month: "short",
    });
    expect(text).toContain("16");
  });

  it.each(LOCALES)("uses the zone the caller names in %s", (locale) => {
    const text = createFormatterFor(locale).dateTime(LATE_EVENING_UTC, {
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Moscow",
    });
    expect(text).toContain("17");
    expect(text).toMatch(/0?2:30/u);
  });
});
