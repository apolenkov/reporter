import { describe, expect, it } from "vitest";

import type { HistoryEntry } from "../../../report-sections";
import {
  compareHistoryWeeks,
  deriveHistoryStats,
  isComparableWeek,
  previousCompletedWeeks,
} from "./lead-history-stats";

const entry = (status: HistoryEntry["status"], id: string = status): HistoryEntry => ({
  id,
  periodId: id,
  weekLabel: "Week 20",
  dateRange: "May 11–17, 2026",
  status,
  submissionState: "unavailable",
  submittedAt: null,
  createdAt: null,
  lastEditAt: null,
  trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
  itemCount: 4,
  riskCount: 1,
  decisionCount: 0,
  priorityCount: 0,
});

describe("deriveHistoryStats", () => {
  it("compares the two newest completed weeks and skips provisional ones", () => {
    const stats = deriveHistoryStats([
      entry("reopened"),
      entry("published", "week-19"),
      entry("draft"),
      entry("archived", "week-17"),
      entry("published", "week-16"),
    ]);

    expect(stats.latest?.id).toBe("week-19");
    expect(stats.previous?.id).toBe("week-17");
    expect(stats).toMatchObject({ submitted: 3, total: 5 });
  });

  it("does not compare a reopened week the lead has resubmitted", () => {
    const stats = deriveHistoryStats([
      { ...entry("submitted", "week-20"), reopened: true },
      entry("submitted", "week-19"),
    ]);

    expect(stats.latest?.id).toBe("week-19");
    expect(stats.previous).toBeUndefined();
    expect(stats.submitted).toBe(2);
  });

  it("has nothing to compare before the first completed week", () => {
    expect(deriveHistoryStats([entry("draft")])).toEqual({
      submitted: 0,
      total: 1,
      latest: undefined,
      previous: undefined,
    });
  });
});

describe("previousCompletedWeeks", () => {
  it("maps each completed week to its earlier completed neighbor in the supplied order", () => {
    const entries = [
      entry("published", "new"),
      entry("draft", "draft"),
      entry("reopened", "reopened"),
      { ...entry("submitted", "resubmitted"), reopened: true },
      entry("submitted", "old"),
      entry("archived", "archive"),
    ];
    const previous = previousCompletedWeeks(entries);
    expect([...previous.keys()]).toEqual(["new", "old"]);
    expect(previous.get("new")?.id).toBe("old");
    expect(previous.get("old")?.id).toBe("archive");
  });

  it("does not invent an earlier week in a filtered list", () => {
    expect(previousCompletedWeeks([entry("published")]).size).toBe(0);
  });

  it("uses the full loaded history beyond the ten displayed rows", () => {
    const entries = Array.from({ length: 52 }, (_, index) => entry("published", String(index)));
    expect(previousCompletedWeeks(entries).get("9")?.id).toBe("10");
    expect(previousCompletedWeeks(entries).get("51")).toBeUndefined();
  });

  it.each(["draft", "reopened"] as const)("does not compare %s weeks", (status) => {
    expect(isComparableWeek(entry(status))).toBe(false);
  });

  it("does not confuse unavailable personal submission data with a compiled publication", () => {
    expect(isComparableWeek(entry("published"))).toBe(true);
    expect(isComparableWeek({ ...entry("submitted"), reopened: true })).toBe(false);
  });
});

describe("compareHistoryWeeks", () => {
  it("compares all six real measures with blocked and at-risk first", () => {
    const before = {
      ...entry("published"),
      trafficLights: { green: 8, yellow: 0, red: 1, empty: 2 },
      riskCount: 2,
      itemCount: 11,
    };
    const now = {
      ...entry("published"),
      trafficLights: { green: 6, yellow: 1, red: 3, empty: 0 },
      riskCount: 4,
      itemCount: 13,
    };
    expect(compareHistoryWeeks(now, before)).toEqual([
      "historyList.moreBlocked",
      "historyList.moreAtRisk",
      "historyList.fewerWithoutStatus",
      "historyList.fewerOnTrack",
      "historyList.moreRisks",
      "historyList.moreItems",
    ]);
    expect(compareHistoryWeeks(before, now)).toEqual([
      "historyList.fewerBlocked",
      "historyList.fewerAtRisk",
      "historyList.moreWithoutStatus",
      "historyList.moreOnTrack",
      "historyList.fewerRisks",
      "historyList.fewerItems",
    ]);
  });

  it("reports no changes when counts are identical", () => {
    expect(compareHistoryWeeks(entry("published"), entry("archived"))).toEqual([]);
  });
});
