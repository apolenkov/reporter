import { describe, expect, it } from "vitest";

import { formatLeadWeekRange, plainSpaces } from "./lead-week-dates";

const NOW = new Date("2026-12-23T12:00:00.000Z");

function range(start: string, locale: "en" | "ru"): string {
  return formatLeadWeekRange(new Date(start), locale, NOW);
}

describe("lead week range", () => {
  it("names one month once", () => {
    expect(range("2026-12-21", "ru")).toBe("21–\u206027 декабря");
    expect(range("2026-12-21", "en")).toBe("December 21–\u206027");
  });

  it("names both months when the week crosses them", () => {
    expect(range("2026-11-30", "ru")).toBe("30 ноября – 6 декабря");
    expect(range("2026-11-30", "en")).toBe("November 30 – December 6");
  });

  it("leaves the year out of a week that touches the current one", () => {
    expect(range("2026-12-28", "ru")).toBe("28 декабря – 3 января");
    expect(range("2026-12-28", "en")).toBe("December 28 – January 3");
  });

  it("adds the year to a week outside the current one", () => {
    expect(range("2024-12-30", "ru")).toMatch(/2024.*2025/u);
    expect(range("2025-12-15", "en")).toContain("2025");
  });

  it("uses only plain spaces, the same on the server and in the browser", () => {
    expect(plainSpaces("6:00\u202FPM, 21\u2009–\u200927")).toBe("6:00 PM, 21 – 27");
    expect(range("2026-12-21", "en")).not.toMatch(/[^\S ]/u);
  });

  it("gives nothing for an invalid start, for the caller's fallback", () => {
    expect(formatLeadWeekRange(new Date("unknown"), "ru", NOW)).toBe("");
  });
});
