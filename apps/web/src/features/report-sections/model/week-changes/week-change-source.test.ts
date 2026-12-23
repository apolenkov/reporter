import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { currentItemWeekChanges } from "./week-change-source";

type SectionItem = ReportSectionReadModel["items"][number];

const STABLE_ID = "b0000000-0000-4000-8000-000000000001";

function record(overrides: Partial<SectionItem>): SectionItem {
  return {
    id: "a0000000-0000-4000-8000-000000000001",
    stableId: STABLE_ID,
    projectId: "c0000000-0000-4000-8000-000000000001",
    activityId: null,
    type: "current",
    text: "Import is ready",
    tag: "delivery",
    workflowStatus: "in_progress",
    pausedReason: null,
    carriedOver: false,
    stageNames: ["Development"],
    ...overrides,
  };
}

function changes(prior: SectionItem, item: SectionItem) {
  return currentItemWeekChanges({
    item,
    stableId: STABLE_ID,
    workflowStatus: item.workflowStatus,
    current: true,
    currentSection: { risks: [] },
    previousSection: { risks: [], items: [prior] },
  });
}

describe("currentItemWeekChanges", () => {
  const prior = record({ nextStepText: "Run the import" });

  it("stays silent when last week's next step is carried over untouched", () => {
    expect(changes(prior, record({ text: "Run the import", workflowStatus: "planned" }))).toEqual(
      [],
    );
  });

  it("compares progress and text with the promised step", () => {
    expect(changes(prior, record({ text: "Run it twice", workflowStatus: "done" }))).toEqual([
      { kind: "status", from: "planned", to: "done" },
      { kind: "text" },
    ]);
  });

  it("compares a record without a next step with the record itself", () => {
    expect(changes(record({}), record({ workflowStatus: "done" }))).toEqual([
      { kind: "status", from: "in_progress", to: "done" },
    ]);
  });
});
