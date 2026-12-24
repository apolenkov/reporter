import { describe, expect, it } from "vitest";

import type { WeeklyPortfolioProduct } from "../../../report-sections";
import { makeItem, makeReport } from "../product/product-accordion.fixtures";
import { buildProductList, countStatuses } from "./product-list-model";

const otherGroupEntry = entry({ id: "p2", name: "Billing", ownerNote: "other group" });

function entry(overrides: Partial<WeeklyPortfolioProduct>): WeeklyPortfolioProduct {
  return {
    id: "p1",
    initials: "PA",
    name: "Product Alpha",
    hasContent: true,
    status: "on-track",
    statusLabel: "On track",
    leads: "Alice",
    currentWeekCount: 1,
    nextWeekCount: 0,
    riskCount: 0,
    ...overrides,
  };
}

const full = makeReport({
  id: "p1",
  status: "at-risk",
  currentWeek: [makeItem({ id: "i1", text: "Drafted work" })],
});

describe("buildProductList", () => {
  it("lists a drafted product once, with the draft's headline and note", () => {
    const model = buildProductList({
      portfolio: [entry({ draftNote: "from a draft" }), entry({ id: "p2", hasContent: false })],
      allProducts: [full],
      shownProducts: [],
    });

    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]).toMatchObject({ draftOnly: true, draftNote: "from a draft" });
    expect(model.quiet.map(({ id }) => id)).toEqual(["p2"]);
    expect(model.total).toBe(2);
  });

  it("opens the submitted records and keeps the drafted status on the closed row", () => {
    const shown = makeReport({ ...full, status: "on-track" });
    const [row] = buildProductList({
      portfolio: [entry({ draftNote: "from a draft" })],
      allProducts: [full],
      shownProducts: [shown],
    }).rows;

    expect(row?.report).toBe(shown);
    expect(row?.headline).toBe(full);
    expect(row?.draftOnly).toBe(false);
  });
});

describe("buildProductList — products without records", () => {
  it("names a product with only a mark among the quiet ones and keeps its section", () => {
    const marked = makeReport({ id: "p2", name: "Billing", unbackedMark: "red" });
    const model = buildProductList({
      portfolio: [otherGroupEntry],
      allProducts: [marked],
      shownProducts: [marked],
    });

    expect(model.rows).toEqual([]);
    expect(model.quiet).toMatchObject([{ id: "p2", otherGroup: true, row: { id: "p2" } }]);
  });

  // The dashboard counts marks of every section, drafts included.
  it("counts a drafted mark the submitted sections do not carry", () => {
    const drafted = makeReport({ ...full, unbackedMark: "yellow" });
    const model = buildProductList({
      portfolio: [entry({})],
      allProducts: [drafted],
      shownProducts: [makeReport(full)],
    });

    expect(model.unbackedCount).toBe(1);
    expect(model.rows[0]?.report.unbackedMark).toBe("yellow");
  });
});

describe("countStatuses", () => {
  it("counts worst first and leaves out what nobody holds", () => {
    expect(countStatuses(["on-track", "blocked", "on-track"])).toEqual([
      { status: "blocked", count: 1 },
      { status: "on-track", count: 2 },
    ]);
  });
});
