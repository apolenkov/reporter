import { describe, expect, it } from "vitest";

import { weekRecordChanges, type WeekRecordSnapshot } from "./week-record-changes";

const previous: WeekRecordSnapshot = {
  text: "Ship import",
  workflowStatus: "in_progress",
  hasRisk: false,
};

describe("weekRecordChanges", () => {
  it("reports nothing without both sides or without a difference", () => {
    expect(weekRecordChanges(null, previous)).toEqual([]);
    expect(weekRecordChanges(previous, null)).toEqual([]);
    expect(weekRecordChanges(previous, { ...previous, text: "  Ship import  " })).toEqual([]);
  });

  it("reports a status change with the previous status", () => {
    expect(weekRecordChanges(previous, { ...previous, workflowStatus: "done" })).toEqual([
      { kind: "status", from: "in_progress", to: "done" },
    ]);
  });

  it("reports risk appearing and clearing", () => {
    expect(weekRecordChanges(previous, { ...previous, hasRisk: true })).toEqual([
      { kind: "risk-appeared" },
    ]);
    expect(weekRecordChanges({ ...previous, hasRisk: true }, previous)).toEqual([
      { kind: "risk-cleared" },
    ]);
  });

  it("reports a text change and combines changes in a stable order", () => {
    expect(
      weekRecordChanges(previous, {
        text: "Ship import v2",
        workflowStatus: "paused",
        hasRisk: true,
      }),
    ).toEqual([
      { kind: "status", from: "in_progress", to: "paused" },
      { kind: "risk-appeared" },
      { kind: "text" },
    ]);
  });
});
