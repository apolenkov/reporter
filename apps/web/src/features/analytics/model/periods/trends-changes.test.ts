import { describe, expect, it } from "vitest";

import { summarizeTrendsChanges } from "./trends-changes";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const REPORT_A = "10000000-0000-4000-8000-000000000001";
const REPORT_B = "10000000-0000-4000-8000-000000000002";

const periods = [
  { periodStart: "2026-08-17", periodEnd: "2026-08-23", reportId: REPORT_A, omissions: OMISSIONS },
  { periodStart: "2026-08-24", periodEnd: "2026-08-30", reportId: REPORT_B, omissions: OMISSIONS },
] as const;

const NO_CHANGES = {
  improved: [],
  worsened: [],
  unknown: [],
  newRisks: [],
  otherNewRisks: 0,
  hasChanges: false,
};

describe("summarizeTrendsChanges", () => {
  it("splits improved and worsened statuses and lists products with new risks", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 0],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["red", "yellow"],
          riskCounts: [1, 3],
          newRiskCounts: [null, 2],
        },
        {
          projectId: "beta",
          projectName: "Beta",
          statuses: ["green", "yellow"],
          riskCounts: [0, 0],
          newRiskCounts: [null, 0],
        },
        {
          projectId: "gamma",
          projectName: "Gamma",
          statuses: ["yellow", "yellow"],
          riskCounts: [2, 1],
          newRiskCounts: [null, 0],
        },
      ],
    });

    expect(changes.improved).toEqual([
      {
        projectId: "alpha",
        projectName: "Alpha",
        previous: "blocked",
        current: "at-risk",
      },
    ]);
    expect(changes.worsened).toEqual([
      {
        projectId: "beta",
        projectName: "Beta",
        previous: "on-track",
        current: "at-risk",
      },
    ]);
    expect(changes.newRisks).toEqual([{ projectId: "alpha", projectName: "Alpha", newRisks: 2 }]);
    expect(changes.hasChanges).toBe(true);
  });

  it("reports no changes when statuses match and no product gained risks", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 0],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["green", "green"],
          riskCounts: [1, 1],
          newRiskCounts: [null, 0],
        },
      ],
    });

    expect(changes).toEqual(NO_CHANGES);
  });

  it("reports no changes below two periods", () => {
    const single = summarizeTrendsChanges({
      periods: [periods[0]],
      newRisksWithoutProduct: [null],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["green"],
          riskCounts: [0],
          newRiskCounts: [null],
        },
      ],
    });
    expect(single.hasChanges).toBe(false);
  });

  it("names a product whose status went missing or appeared", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 0],
      rows: [
        {
          projectId: "beta",
          projectName: "Beta",
          statuses: [null, "red"],
          riskCounts: [0, 0],
          newRiskCounts: [null, 0],
        },
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["red", null],
          riskCounts: [3, 0],
          newRiskCounts: [null, 0],
        },
      ],
    });

    expect(changes.unknown).toEqual([
      { projectId: "alpha", projectName: "Alpha", previous: "blocked", current: "empty" },
      { projectId: "beta", projectName: "Beta", previous: "empty", current: "blocked" },
    ]);
    expect(changes.improved).toEqual([]);
    expect(changes.worsened).toEqual([]);
    expect(changes.hasChanges).toBe(true);
  });

  it("lists the new risks that belong to no product", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 3],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["green", "green"],
          riskCounts: [1, 2],
          newRiskCounts: [null, 1],
        },
      ],
    });

    expect(changes.newRisks).toEqual([{ projectId: "alpha", projectName: "Alpha", newRisks: 1 }]);
    expect(changes.otherNewRisks).toBe(3);
    expect(changes.hasChanges).toBe(true);
  });

  it("takes the server's count even when the number of open risks did not grow", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 1],
      rows: [
        {
          projectId: "alpha",
          projectName: "Alpha",
          statuses: ["green", "green"],
          riskCounts: [1, 1],
          newRiskCounts: [null, 1],
        },
      ],
    });

    expect(changes.newRisks).toEqual([{ projectId: "alpha", projectName: "Alpha", newRisks: 1 }]);
    expect(changes.otherNewRisks).toBe(1);
    expect(changes.hasChanges).toBe(true);
  });

  it("sorts each list by product name", () => {
    const changes = summarizeTrendsChanges({
      periods,
      newRisksWithoutProduct: [null, 0],
      rows: [
        {
          projectId: "z",
          projectName: "Zeta",
          statuses: ["green", "red"],
          riskCounts: [0, 1],
          newRiskCounts: [null, 1],
        },
        {
          projectId: "a",
          projectName: "Alpha",
          statuses: ["green", "yellow"],
          riskCounts: [0, 1],
          newRiskCounts: [null, 1],
        },
      ],
    });

    expect(changes.worsened.map((change) => change.projectName)).toEqual(["Alpha", "Zeta"]);
    expect(changes.newRisks.map((change) => change.projectName)).toEqual(["Alpha", "Zeta"]);
  });
});
