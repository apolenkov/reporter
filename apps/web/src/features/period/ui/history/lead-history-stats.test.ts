import { describe, expect, it } from "vitest";

import type { HistoryEntry } from "../../../report-sections";
import { deriveHistoryStats, worstWeekTone } from "./lead-history-stats";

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

describe("worstWeekTone", () => {
  it.each([
    [{ green: 8, yellow: 2, red: 1, empty: 0 }, "blocked"],
    [{ green: 8, yellow: 2, red: 0, empty: 3 }, "at-risk"],
    [{ green: 8, yellow: 0, red: 0, empty: 0 }, "on-track"],
    [{ green: 8, yellow: 0, red: 0, empty: 4 }, "none"],
    [{ green: 0, yellow: 0, red: 0, empty: 0 }, "none"],
  ] as const)("reads %o as %s", (trafficLights, tone) => {
    expect(worstWeekTone({ status: "submitted", trafficLights })).toBe(tone);
  });

  it("gives a draft no status color", () => {
    const trafficLights = { green: 0, yellow: 0, red: 3, empty: 0 };
    expect(worstWeekTone({ status: "draft", trafficLights })).toBe("none");
    expect(worstWeekTone({ status: "reopened", trafficLights })).toBe("blocked");
  });
});
