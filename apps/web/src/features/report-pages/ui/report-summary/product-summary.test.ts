import { describe, expect, it } from "vitest";

import { makeItem, makeReport, makeRisk } from "../product/product-accordion.fixtures";
import { productEssence } from "./product-summary";

describe("productEssence", () => {
  it("prefers a blocker problem over another risk and the week outcome", () => {
    const report = makeReport({
      status: "blocked",
      risks: [
        makeRisk({ id: "r1", severity: "at-risk", problem: "Capacity is short" }),
        makeRisk({ id: "r2", severity: "blocked", problem: "Release is blocked by the audit" }),
      ],
      currentWeek: [makeItem({ id: "i1", text: "Ship the release" })],
    });

    expect(productEssence(report)).toEqual({
      kind: "text",
      text: "Release is blocked by the audit",
    });
  });

  it("falls back to a risk problem", () => {
    const report = makeReport({
      status: "at-risk",
      risks: [makeRisk({ id: "r1", severity: "at-risk", problem: "Capacity is short" })],
    });

    expect(productEssence(report)).toEqual({ kind: "text", text: "Capacity is short" });
  });

  it.each(["blocked", "at-risk"] as const)(
    "says the reason is missing for a %s product without a risk record",
    (status) => {
      const report = makeReport({
        status,
        needsAttention: "Project is flagged red.",
        currentWeek: [makeItem({ id: "i1", text: "Ship the release" })],
      });

      expect(productEssence(report)).toEqual({ kind: "missingReason" });
    },
  );

  it("shows the highest-ranked current-week item for a calm product", () => {
    const report = makeReport({
      currentWeek: [
        makeItem({ id: "i1", text: "Unranked work" }),
        makeItem({ id: "i2", text: "Ranked outcome", priorityRank: 1 }),
      ],
    });

    expect(productEssence(report)).toEqual({ kind: "text", text: "Ranked outcome" });
  });

  it.each(["paused", "postponed"] as const)("never calls %s work the week outcome", (status) => {
    const putOff = makeItem({ id: "i1", text: "Put off", priorityRank: 1, status });

    expect(productEssence(makeReport({ currentWeek: [putOff] }))).toEqual({ kind: "noOutcome" });
    expect(
      productEssence(
        makeReport({ currentWeek: [putOff, makeItem({ id: "i2", text: "Shipped the import" })] }),
      ),
    ).toEqual({ kind: "text", text: "Shipped the import" });
  });

  it("says there is no outcome for a calm product with only a plan", () => {
    const report = makeReport({ nextWeek: [makeItem({ id: "i1", text: "Start the pilot" })] });

    expect(productEssence(report)).toEqual({ kind: "noOutcome" });
  });

  it("keeps a line for a calm row whose mark the section explains", () => {
    const report = makeReport({
      unbackedMark: "yellow",
      nextWeek: [makeItem({ id: "i1", text: "Start the pilot" })],
    });

    expect(productEssence(report)).toEqual({ kind: "noOutcome" });
  });
});
