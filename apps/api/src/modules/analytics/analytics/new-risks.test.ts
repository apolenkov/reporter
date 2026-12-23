import { describe, expect, it } from "vitest";

import { type ComparableRiskReport, countNewRisks, newRisksByPeriod } from "./new-risks.js";

const PRODUCT = "60000000-0000-4000-8000-000000000001";
const OTHER_PRODUCT = "60000000-0000-4000-8000-000000000002";

const risk = (stableId: string, text: string, projectId: string | null = PRODUCT) => ({
  projectId,
  stableId,
  text,
});

const week = (...risks: ComparableRiskReport["sections"][number]["risks"]) => ({
  sections: [{ risks }],
});

function newCount(previous: ComparableRiskReport, latest: ComparableRiskReport): number | null {
  return countNewRisks(newRisksByPeriod([previous, latest]), () => true)[1] ?? null;
}

describe("new risks against the previous period", () => {
  it("counts a risk opened while another was closed", () => {
    const previous = week(risk("a", "Vendor is late"), risk("b", "No test stand"));
    const latest = week(risk("a", "Vendor is late"), risk("c", "Key person leaves"));

    expect(newCount(previous, latest)).toBe(1);
  });

  it.each([
    { label: "as it was", text: "Vendor is late" },
    { label: "with other case and spacing", text: "  VENDOR   is\n late " },
    { label: "in another Unicode form", text: "Ｖendor is late" },
  ])("knows a copied risk under a new identity by its text $label", ({ text }) => {
    expect(newCount(week(risk("a", "Vendor is late")), week(risk("b", text)))).toBe(0);
  });

  it("lets one earlier risk explain only one of two equal later ones", () => {
    const latest = week(risk("b", "Vendor is late"), risk("c", "Vendor is late"));

    expect(newCount(week(risk("a", "Vendor is late")), latest)).toBe(1);
  });

  // Known limit: nothing connects the two records.
  it("counts a reworded risk under a new identity", () => {
    expect(newCount(week(risk("a", "Vendor is late")), week(risk("b", "Supplier slips")))).toBe(1);
  });

  it("does not let another product's risk explain it", () => {
    const previous = week(risk("a", "Vendor is late", OTHER_PRODUCT));

    expect(newCount(previous, week(risk("b", "Vendor is late")))).toBe(1);
    expect(newCount(previous, week(risk("a", "Vendor is late")))).toBe(1);
  });

  it("keeps an identity the previous period already had, whatever its text says now", () => {
    expect(newCount(week(risk("a", "Vendor is late")), week(risk("a", "Vendor left")))).toBe(0);
  });

  it("matches identities before texts", () => {
    const previous = week(risk("a", "First"), risk("b", "Second"));
    const latest = week(risk("a", "Second"), risk("c", "First"));

    expect(newCount(previous, latest)).toBe(1);
  });

  it("compares with the previous period only", () => {
    const reports = [week(risk("a", "Vendor is late")), week(), week(risk("a", "Vendor is late"))];

    expect(countNewRisks(newRisksByPeriod(reports), () => true)).toEqual([null, 0, 1]);
  });

  it("counts risks without a product apart, and only the requested product", () => {
    const reports = [week(), week(risk("a", "Ours"), risk("b", "Loose", null))];

    expect(countNewRisks(newRisksByPeriod(reports), (row) => row.projectId === null)).toEqual([
      null,
      1,
    ]);
    expect(countNewRisks(newRisksByPeriod(reports, PRODUCT), () => true)).toEqual([null, 1]);
  });
});
