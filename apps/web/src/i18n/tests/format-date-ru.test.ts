// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  formatDateTime,
  formatPeriodLabel,
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../shared/lib/format/format-date";
import { createFormatterFor } from "../translate";

describe("Russian dates and numbers via the i18n library", () => {
  it("formats period labels with Russian weeks and months", () => {
    const start = new Date("2026-04-14T00:00:00.000Z");
    const end = new Date("2026-04-20T00:00:00.000Z");
    expect(formatWeekLabel(start, "ru")).toBe("Неделя 16");
    expect(formatPeriodRangeWithYear(start, end, "ru")).toContain("апр.");
    expect(formatPeriodLabel(start, end, "ru")).toBe("Неделя 16, 14–20 апр. 2026");
    expect(formatPeriodRangeWithYear(start, end, "en")).toBe("Apr 14–20, 2026");
  });

  it("formats timestamps and numbers with Russian locale rules", () => {
    const formatted = formatDateTime(new Date("2026-04-20T12:30:00.000Z"), "ru", "Europe/Moscow");
    expect(formatted).toContain("апр.");
    expect(createFormatterFor("ru").number(1234)).toMatch(/1\s234/u);
  });
});

it.each([
  { start: "2026-05-04", end: "2026-05-10", ru: "4–10 мая 2026", en: "May 4–10, 2026" },
  { start: "2026-05-25", end: "2026-06-01", ru: "25 мая — 1 июн. 2026", en: "May 25–Jun 1, 2026" },
  {
    start: "2026-12-28",
    end: "2027-01-03",
    ru: "28 дек. 2026 — 3 янв. 2027",
    en: "Dec 28, 2026–Jan 3, 2027",
  },
] as const)("keeps calendar context from $start to $end", ({ start, end, ru, en }) => {
  expect(formatPeriodRangeWithYear(start, end, "ru")).toBe(ru);
  expect(formatPeriodRangeWithYear(start, end, "en")).toBe(en);
});
