import { describe, expect, it } from "vitest";

import { latestPeriodPair } from "./analytics-periods";

const OMISSIONS = { risks: 0, decisions: 0, unknown: false };
const period = (periodStart: string, periodEnd: string, reportId: string) => ({
  periodStart,
  periodEnd,
  reportId,
  omissions: OMISSIONS,
});

describe("latestPeriodPair", () => {
  it("returns the two most recent period-end labels (B is newest)", () => {
    const periods = [
      period("2026-05-12", "2026-05-17", "10000000-0000-4000-8000-000000000001"),
      period("2026-05-20", "2026-05-24", "10000000-0000-4000-8000-000000000002"),
      period("2026-05-25", "2026-05-31", "10000000-0000-4000-8000-000000000003"),
      period("2026-06-01", "2026-06-07", "10000000-0000-4000-8000-000000000004"),
      period("2026-06-08", "2026-06-14", "10000000-0000-4000-8000-000000000005"),
    ];
    expect(latestPeriodPair(periods)).toEqual({
      periodA: "2026-06-07",
      periodB: "2026-06-14",
    });
  });

  it("works with exactly two periods", () => {
    expect(
      latestPeriodPair([
        period("2026-05-12", "2026-05-17", "10000000-0000-4000-8000-000000000001"),
        period("2026-05-20", "2026-05-24", "10000000-0000-4000-8000-000000000002"),
      ]),
    ).toEqual({
      periodA: "2026-05-17",
      periodB: "2026-05-24",
    });
  });

  it("returns null when fewer than two periods exist", () => {
    expect(latestPeriodPair([])).toBeNull();
    expect(
      latestPeriodPair([
        period("2026-05-20", "2026-05-24", "10000000-0000-4000-8000-000000000001"),
      ]),
    ).toBeNull();
  });
});
