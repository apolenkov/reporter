import { describe, expect, it } from "vitest";

import { sortByPriorityRank } from "./priority-sort";

describe("sortByPriorityRank", () => {
  it("restores a deleted row between its neighbours after legacy rows and below priorities", () => {
    const expected = [
      "00000000-0000-4000-8000-000000000001",
      "ffffffff-ffff-4fff-bfff-ffffffffffff",
      "01900000-0000-7000-8000-000000000001",
      "01900000-0000-7001-8000-000000000002",
    ];
    const [first, last, deleted, newest] = expected.map((stableId) => ({ stableId }));
    if (!first || !last || !deleted || !newest) throw new Error("Missing record");
    const priority = { stableId: "01910000-0000-7000-8000-000000000000", priorityRank: 1 };
    const restored = sortByPriorityRank([newest, last, priority, first, deleted]);
    expect(restored.map((row) => row.stableId)).toEqual([priority.stableId, ...expected]);
  });

  it("floats ranked rows to the top in ascending rank", () => {
    const rows = [
      { id: "a", priorityRank: 3 },
      { id: "b", priorityRank: 1 },
      { id: "c", priorityRank: 2 },
    ];

    expect(sortByPriorityRank(rows).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });

  it("keeps unranked rows in source order, after all ranked rows", () => {
    const rows = [
      { id: "u1", priorityRank: null },
      { id: "p2", priorityRank: 2 },
      { id: "u2", priorityRank: undefined },
      { id: "p1", priorityRank: 1 },
    ];

    expect(sortByPriorityRank(rows).map((r) => r.id)).toEqual(["p1", "p2", "u1", "u2"]);
  });

  it("keeps duplicate-rank rows adjacent in source order (stable)", () => {
    const rows = [
      { id: "x", priorityRank: 2 },
      { id: "y", priorityRank: 2 },
      { id: "z", priorityRank: 1 },
    ];

    expect(sortByPriorityRank(rows).map((r) => r.id)).toEqual(["z", "x", "y"]);
  });

  it("does not mutate the input array", () => {
    const rows = [
      { id: "a", priorityRank: 2 },
      { id: "b", priorityRank: 1 },
    ];

    sortByPriorityRank(rows);

    expect(rows.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("orders equal-rank and unranked rows by ascending stableId while keeping ranked rows first", () => {
    const rows = [
      { id: "u-late", stableId: "c-stable", priorityRank: null },
      { id: "u-early", stableId: "a-stable", priorityRank: null },
      { id: "p1-late", stableId: "z-stable", priorityRank: 1 },
      { id: "p1-early", stableId: "b-stable", priorityRank: 1 },
    ];

    expect(sortByPriorityRank(rows).map((r) => r.id)).toEqual([
      "p1-early",
      "p1-late",
      "u-early",
      "u-late",
    ]);
  });
});
