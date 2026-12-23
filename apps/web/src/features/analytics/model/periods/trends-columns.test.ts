import { describe, expect, it } from "vitest";

import { buildTrendsDisplayColumns } from "./trends-columns";

const period = (periodStart: string, periodEnd: string) => ({ periodStart, periodEnd });

describe("buildTrendsDisplayColumns", () => {
  it("shows the newest period first without a gap when periods are adjacent", () => {
    const columns = buildTrendsDisplayColumns([
      period("2026-08-17", "2026-08-23"),
      period("2026-08-24", "2026-08-30"),
    ]);

    expect(columns).toEqual([
      { kind: "period", period: period("2026-08-24", "2026-08-30"), index: 1 },
      { kind: "period", period: period("2026-08-17", "2026-08-23"), index: 0 },
    ]);
  });

  it("inserts a gap column between periods with missing days, newest on the left", () => {
    const columns = buildTrendsDisplayColumns([
      period("2026-08-17", "2026-08-23"),
      period("2026-08-24", "2026-08-30"),
      period("2026-09-21", "2026-09-27"),
    ]);

    expect(columns.map((column) => column.kind)).toEqual(["period", "gap", "period", "period"]);
    expect(columns[0]).toMatchObject({ kind: "period", index: 2 });
    expect(columns[1]).toEqual({
      kind: "gap",
      key: "gap-2026-08-30-2026-09-21",
    });
    expect(columns[2]).toMatchObject({ kind: "period", index: 1 });
  });

  it("does not take the weekend between working weeks for a missing report", () => {
    const columns = buildTrendsDisplayColumns([
      period("2026-08-17", "2026-08-21"),
      period("2026-08-24", "2026-08-28"),
    ]);

    expect(columns.map((column) => column.kind)).toEqual(["period", "period"]);
  });

  it("keeps manual longer periods without a gap and marks every real break", () => {
    const columns = buildTrendsDisplayColumns([
      period("2026-04-01", "2026-04-30"),
      period("2026-05-01", "2026-05-07"),
      period("2026-05-20", "2026-05-26"),
    ]);

    expect(columns.map((column) => column.kind)).toEqual(["period", "gap", "period", "period"]);
  });

  it("marks the weeks missed since the last publication", () => {
    const columns = buildTrendsDisplayColumns([period("2026-11-23", "2026-11-27")], "2026-12-23");

    expect(columns.map((column) => column.kind)).toEqual(["gap", "period"]);
    expect(columns[0]).toEqual({ kind: "gap", key: "gap-2026-11-27-2026-12-23" });
  });

  it.each([
    ["2026-12-18", "2026-12-23", ["period"]],
    ["2026-12-18", "2026-12-27", ["period"]],
    ["2026-12-20", "2026-12-28", ["gap", "period"]],
  ])("counts only whole weeks before the current one after %s on %s", (end, today, kinds) => {
    const columns = buildTrendsDisplayColumns([period("2026-12-14", end)], today);

    expect(columns.map((column) => column.kind)).toEqual(kinds);
  });

  it("returns no columns for an empty list", () => {
    expect(buildTrendsDisplayColumns([], "2026-12-23")).toEqual([]);
  });
});
