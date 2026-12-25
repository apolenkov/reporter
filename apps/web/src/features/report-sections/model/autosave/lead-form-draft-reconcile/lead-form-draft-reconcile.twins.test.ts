import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import { reconcileSavedIdentities } from "./lead-form-draft-reconcile";

type Item = ReportSectionReadModel["items"][number];

function record(id: string, stableId?: string, text = "Same words"): Item {
  return {
    id,
    stableId,
    projectId: "44444444-4444-4444-8444-444444444444",
    activityId: null,
    type: "current",
    text,
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
  };
}

const sectionOf = (...items: Item[]) => makeReportSectionFixture({ items });
const keyOf = (section: ReportSectionReadModel) =>
  encodeDraftSaveComparisonKey(sectionToDraftPayload(section));

// The draft as the page holds it once the server has answered its own save.
function afterSave(draft: ReportSectionReadModel, saved: ReportSectionReadModel) {
  return reconcileSavedIdentities(draft, saved, sectionToDraftPayload(draft));
}

// A save recreates the rows, so twins come back in either order.
describe("records with the same words", () => {
  const draft = sectionOf(record("row-1", "line-1"), record("client-2"));
  const older = record("row-3", "line-1");
  const newer = record("row-4", "line-2");

  it.each([
    ["the saved one first", [older, newer]],
    ["the new one first", [newer, older]],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("keeps each on its own row with %s", (_order, rows) => {
    const saved = sectionOf(...rows);
    const result = afterSave(draft, saved);
    expect(result.items.map((item) => item.stableId)).toEqual(["line-1", "line-2"]);
    expect(keyOf(result)).toBe(keyOf(saved));
  });

  it("gives two new records of one save a row each", () => {
    const saved = sectionOf(newer, record("row-5", "line-3"));
    const result = afterSave(sectionOf(record("client-1"), record("client-2")), saved);
    expect(new Set(result.items.map((item) => item.stableId)).size).toBe(2);
    expect(keyOf(result)).toBe(keyOf(saved));
  });

  it.each(["risks", "decisions"] as const)("keeps twin %s on their own rows", (kind) => {
    const row = (id: string, stableId?: string) =>
      kind === "risks"
        ? { id, stableId, risk: "Same words", impact: "", mitigation: "", severity: "at-risk" }
        : { id, stableId, text: "Same words", owner: "Lead", impact: "" };
    const section = (...rows: ReturnType<typeof row>[]) =>
      makeReportSectionFixture({ [kind]: rows });
    const saved = section(row("row-4", "line-2"), row("row-3", "line-1"));
    const result = afterSave(section(row("row-1", "line-1"), row("client-2")), saved);
    expect(result[kind].map((record) => record.stableId)).toEqual(["line-1", "line-2"]);
    expect(keyOf(result)).toBe(keyOf(saved));
  });

  it.each([
    ["changed the saved record", [newer, record("row-3", "line-1", "Changed elsewhere")]],
    ["added one more", [newer, older, record("row-6", "line-4")]],
    ["removed the saved record", [newer]],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("still differs from a server where someone else %s", (_change, rows) => {
    const saved = sectionOf(...rows);
    expect(keyOf(afterSave(draft, saved))).not.toBe(keyOf(saved));
  });
});
