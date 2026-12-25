import type { RiskSeverity, TrafficLightStatus } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { deriveActivityStatus } from "./report-sections/report-sections.status-derivation";

// Grid of the status-derivation rules: a diff in these assertions means a
// behavior change, not a test that needs updating.
// Every grid risk is complete; incomplete drafts have their own cases below.
const DETAILS = { impact: "Delivery slips", mitigation: "Escalate" } as const;

describe("deriveActivityStatus — characterization grid", () => {
  const storedStatuses: readonly (TrafficLightStatus | null)[] = ["green", "yellow", "red", null];
  const riskSets: {
    readonly label: string;
    readonly risks: readonly { severity: RiskSeverity }[];
  }[] = [
    { label: "no risks", risks: [] },
    { label: "one at-risk", risks: [{ severity: "at-risk" }] },
    { label: "one blocked", risks: [{ severity: "blocked" }] },
    {
      label: "at-risk + blocked",
      risks: [{ severity: "at-risk" }, { severity: "blocked" }],
    },
  ];

  // Rows follow storedStatuses; columns follow riskSets.
  const expected: readonly {
    readonly derivedStatus: TrafficLightStatus | null;
    readonly alarmFloor: TrafficLightStatus | null;
  }[][] = [
    [
      { derivedStatus: "green", alarmFloor: null },
      { derivedStatus: "yellow", alarmFloor: "yellow" },
      { derivedStatus: "red", alarmFloor: "red" },
      { derivedStatus: "red", alarmFloor: "red" },
    ],
    [
      { derivedStatus: "yellow", alarmFloor: null },
      { derivedStatus: "yellow", alarmFloor: "yellow" },
      { derivedStatus: "red", alarmFloor: "red" },
      { derivedStatus: "red", alarmFloor: "red" },
    ],
    [
      { derivedStatus: "red", alarmFloor: null },
      { derivedStatus: "red", alarmFloor: "yellow" },
      { derivedStatus: "red", alarmFloor: "red" },
      { derivedStatus: "red", alarmFloor: "red" },
    ],
    [
      { derivedStatus: null, alarmFloor: null },
      { derivedStatus: "yellow", alarmFloor: "yellow" },
      { derivedStatus: "red", alarmFloor: "red" },
      { derivedStatus: "red", alarmFloor: "red" },
    ],
  ];

  const cases = storedStatuses.flatMap((stored, storedIndex) =>
    riskSets.map((riskSet, riskIndex) => ({
      stored,
      riskLabel: riskSet.label,
      risks: riskSet.risks,
      expected: expected[storedIndex]?.[riskIndex],
    })),
  );

  it.each(cases)(
    "stored=$stored risks=$riskLabel",
    ({ stored, risks, expected: expectedResult }) => {
      expect(
        deriveActivityStatus(
          stored,
          risks.map((r) => ({ ...r, ...DETAILS })),
        ),
      ).toEqual(expectedResult);
    },
  );

  it.each([
    ["impact", { impact: null, mitigation: "Escalate" }],
    ["mitigation", { impact: "Delivery slips", mitigation: null }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("a blocked risk without %s floors nothing", (_detail, details) => {
    expect(deriveActivityStatus("green", [{ severity: "blocked", ...details }])).toEqual({
      derivedStatus: "green",
      alarmFloor: null,
    });
  });

  it("the same risk floors the Activity once both details are present", () => {
    expect(deriveActivityStatus("green", [{ severity: "blocked", ...DETAILS }])).toEqual({
      derivedStatus: "red",
      alarmFloor: "red",
    });
  });
});
