import { describe, expect, it } from "vitest";

import { buildLeadFormLoadedViewModel } from "./lead-form-loaded-view-model";
import { makeHistoryEntry, makeInput } from "./lead-form-loaded-view-model.fixtures";
import { leadPeriodLabel } from "./lead-form-write-port/lead-period-label";

describe("period breadcrumb label", () => {
  const history = [
    makeHistoryEntry("report-new", "2026-06-15"),
    makeHistoryEntry("report-mid", "2026-06-08"),
    makeHistoryEntry("report-old", "2026-06-01", { archived: true }),
  ];
  const build = (selectedPeriodId: string) =>
    buildLeadFormLoadedViewModel(makeInput({ history, selectedPeriodId }));

  it("labels the addressed visible period", () => {
    const vm = build("report-mid");
    expect(leadPeriodLabel(vm, "report-mid")).toBe("Week 24, Jun 8, 2026");
  });

  it("labels a retained selected archived period exactly", () => {
    const vm = build("report-old");
    expect(leadPeriodLabel(vm, "report-old")).toBe("Week 23, Jun 1, 2026");
  });

  it.each([null, undefined])(
    "falls back to the newest visible period for an absent address (%s)",
    (reportId) => {
      const vm = build("report-new");
      expect(leadPeriodLabel(vm, reportId)).toBe("Week 25, Jun 15, 2026");
    },
  );

  it("returns undefined for a provided id outside the visible periods", () => {
    // A valid older report can sit outside the bounded history page; its label
    // must never be borrowed from an unrelated visible period.
    const vm = build("report-new");
    expect(leadPeriodLabel(vm, "report-not-in-history")).toBeUndefined();
  });

  it("treats an empty string as a provided-but-missing id, not an absent address", () => {
    const vm = build("report-new");
    expect(leadPeriodLabel(vm, "")).toBeUndefined();
  });

  it("returns undefined when no period is visible", () => {
    const vm = buildLeadFormLoadedViewModel(makeInput({ history: [] }));
    expect(leadPeriodLabel(vm, null)).toBeUndefined();
  });
});
