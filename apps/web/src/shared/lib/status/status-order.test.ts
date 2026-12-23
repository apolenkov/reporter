import { describe, expect, it } from "vitest";

import { compareByReportSeverityThenName, compareBySeverityThenName } from "./status-order";

describe("compareBySeverityThenName", () => {
  it("orders Blocked, At risk, On track, then no updates, names breaking ties", () => {
    const rows = [
      { status: "empty", name: "Alpha" },
      { status: "on-track", name: "Бета" },
      { status: "blocked", name: "Zeta" },
      { status: "on-track", name: "Альфа" },
      { status: "at-risk", name: "Gamma" },
    ] as const;
    expect(rows.toSorted(compareBySeverityThenName).map(({ name }) => name)).toEqual([
      "Zeta",
      "Gamma",
      "Альфа",
      "Бета",
      "Alpha",
    ]);
  });
});

describe("compareByReportSeverityThenName", () => {
  it("puts no-status products before calm on-track products", () => {
    const rows = [
      { status: "on-track", name: "Calm" },
      { status: "empty", name: "Unset" },
      { status: "blocked", name: "Stopped" },
      { status: "at-risk", name: "Risky" },
    ] as const;

    expect(rows.toSorted(compareByReportSeverityThenName).map(({ name }) => name)).toEqual([
      "Stopped",
      "Risky",
      "Unset",
      "Calm",
    ]);
  });
});
