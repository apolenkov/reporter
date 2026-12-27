import type { TrafficLightHistoryOutput } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { groupHistoryRows } from "./trends-changes";

type Row = TrafficLightHistoryOutput["rows"][number];
function row(projectName: string, statuses: Row["statuses"], newRisks = 0): Row {
  return {
    projectId: projectName,
    projectName,
    statuses,
    riskCounts: statuses.map(() => 1),
    newRiskCounts: statuses.map((_, index) => (index === statuses.length - 1 ? newRisks : 0)),
  };
}

describe("groupHistoryRows", () => {
  it("puts deterioration before improvement and new risks, then folds equal known statuses", () => {
    const improved = row("Alpha", ["red", "yellow"], 2);
    const worsened = row("Beta", ["green", "yellow"]);
    const risks = row("Delta", ["green", "green"], 2);
    const unchanged = row("Gamma", ["yellow", "yellow"]);
    const groups = groupHistoryRows([improved, unchanged, risks, worsened], 1);
    expect(groups.attention).toEqual([worsened, improved, risks]);
    expect(groups.unchanged).toEqual([unchanged]);
    expect(groups.noStatus).toEqual([]);
  });

  it("folds a known equal status with no actual new risk", () => {
    const unchanged = row("Alpha", ["green", "green"]);
    expect(groupHistoryRows([unchanged], 1)).toEqual({
      attention: [],
      unchanged: [unchanged],
      noStatus: [],
    });
  });

  it("orders single-period rows by severity rather than claiming changes", () => {
    const blocked = row("Zeta", ["red"]);
    const risk = row("Beta", ["yellow"]);
    const track = row("Alpha", ["green"]);
    const noStatus = row("Never", [null]);
    expect(groupHistoryRows([track, risk, noStatus, blocked], 0)).toEqual({
      attention: [blocked, risk, track],
      unchanged: [],
      noStatus: [noStatus],
    });
  });

  it("does not confuse missing endpoints with deterioration or unchanged known status", () => {
    const disappeared = row("Alpha", ["red", null]);
    const appeared = row("Beta", [null, "red"]);
    const never = row("Never", [null, null]);
    expect(groupHistoryRows([never, appeared, disappeared], 1)).toEqual({
      attention: [disappeared, appeared],
      unchanged: [],
      noStatus: [never],
    });
  });

  it("keeps a new risk attached to its product ahead of an appeared status", () => {
    const risk = row("Risk", ["green", "green"], 3);
    const appeared = row("Appeared", [null, "red"]);
    const groups = groupHistoryRows([appeared, risk], 1);
    expect(groups.attention).toEqual([risk, appeared]);
    expect(groups.attention[0]?.newRiskCounts).toEqual([0, 3]);
  });

  it("takes the server's new count even if open risks did not increase", () => {
    const risk = row("Alpha", ["green", "green"], 1);
    expect(risk.riskCounts).toEqual([1, 1]);
    expect(groupHistoryRows([risk], 1).attention).toEqual([risk]);
    expect(groupHistoryRows([risk], 1).unchanged).toEqual([]);
  });

  it("sorts equal priority rows by product name without mutating source", () => {
    const zeta = row("Zeta", ["green", "red"], 1);
    const alpha = row("Alpha", ["green", "yellow"], 1);
    const source = [zeta, alpha];
    expect(groupHistoryRows(source, 1).attention).toEqual([alpha, zeta]);
    expect(source).toEqual([zeta, alpha]);
  });
});
