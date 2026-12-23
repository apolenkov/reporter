import type { CompiledHistoryEntry, CompiledHistoryResult } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { findReportPublication } from "./report-publication";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_REPORT_ID = "22222222-2222-4222-8222-222222222222";
const PUBLISHED_AT = new Date("2026-12-20T09:00:00.000Z");

function makeEntry(overrides: Partial<CompiledHistoryEntry> = {}): CompiledHistoryEntry {
  return {
    reportId: REPORT_ID,
    periodStart: new Date("2026-12-14T00:00:00.000Z"),
    periodEnd: new Date("2026-12-20T23:59:59.000Z"),
    publishedAt: PUBLISHED_AT,
    archived: false,
    reopened: false,
    publishedByName: "Ivanov Ivan",
    trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
    markedWithoutRiskCount: 0,
    itemCount: 1,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    productCount: 1,
    sectionCount: 1,
    ...overrides,
  };
}

function history(
  ...entries: readonly CompiledHistoryEntry[]
): Pick<CompiledHistoryResult, "entries" | "organizationTimeZone"> {
  return { entries, organizationTimeZone: "Europe/Moscow" };
}

describe("findReportPublication", () => {
  it("lifts the matching history entry date and publisher", () => {
    const other = makeEntry({ reportId: OTHER_REPORT_ID, publishedByName: "Other Head" });

    expect(findReportPublication(history(other, makeEntry()), REPORT_ID)).toEqual({
      publishedAt: PUBLISHED_AT,
      timeZone: "Europe/Moscow",
      publishedByName: "Ivanov Ivan",
    });
  });

  it("returns no publication when the report is absent or unpublished", () => {
    expect(findReportPublication(undefined, REPORT_ID)).toBeUndefined();
    expect(findReportPublication(history(makeEntry()), OTHER_REPORT_ID)).toBeUndefined();
    expect(
      findReportPublication(history(makeEntry({ publishedAt: null })), REPORT_ID),
    ).toBeUndefined();
  });

  it.each([null, " ".repeat(3)])("keeps only the date for the publisher %j", (publishedByName) => {
    expect(findReportPublication(history(makeEntry({ publishedByName })), REPORT_ID)).toEqual({
      publishedAt: PUBLISHED_AT,
      timeZone: "Europe/Moscow",
    });
  });
});
