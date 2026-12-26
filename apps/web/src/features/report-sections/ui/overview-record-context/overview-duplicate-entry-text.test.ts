import { describe, expect, it } from "vitest";

import {
  duplicateLineIndexes,
  isDuplicateEntryText,
  normalizeEntryText,
  weekEntryTextsIndex,
  weekEntryTextsKey,
} from "./overview-duplicate-entry-text";

describe("normalizeEntryText", () => {
  it("ignores casing and repeated spaces around and inside the text", () => {
    expect(normalizeEntryText("  Shipped   the IMPORTER \n")).toBe("shipped the importer");
    expect(normalizeEntryText("shipped\tthe\r\nimporter")).toBe(
      normalizeEntryText("Shipped the importer"),
    );
  });
});

describe("isDuplicateEntryText", () => {
  it("matches an entry that differs only in casing and spacing", () => {
    expect(isDuplicateEntryText(" Ship  Importer ", ["ship importer"])).toBe(true);
    expect(isDuplicateEntryText("SHIP IMPORTER", ["Shipped importer"])).toBe(false);
  });

  it("never treats a blank entry as a duplicate", () => {
    expect(isDuplicateEntryText(" ".repeat(3), ["", " ".repeat(2)])).toBe(false);
  });
});

describe("duplicateLineIndexes", () => {
  it("indexes every line repeating an existing entry and lines repeating each other", () => {
    const lines = ["Ship importer", "Fix flaky test", "ship  IMPORTER", "Fix flaky test", " "];
    expect(duplicateLineIndexes(lines, ["shipped the importer", "ship importer"])).toEqual([
      0, 2, 3,
    ]);
  });

  it("returns no indexes when every pasted line is new", () => {
    expect(duplicateLineIndexes(["One", "Two"], ["Three"])).toEqual([]);
  });
});

describe("weekEntryTextsIndex", () => {
  it("keys the unit's texts by parent and week", () => {
    const units = [
      {
        id: "p-1",
        kind: "product" as const,
        columns: {
          currentWeek: { items: [{ text: " Shipped  importer ", stableId: "s-1" }] },
          nextWeek: { items: [{ text: "Verify in staging", stableId: "s-2" }] },
        },
      },
    ];
    const index = weekEntryTextsIndex(units);
    expect(index.get(weekEntryTextsKey("product", "p-1", "current"))).toEqual(["shipped importer"]);
    expect(index.get(weekEntryTextsKey("product", "p-1", "next"))).toEqual(["verify in staging"]);
    expect(index.get(weekEntryTextsKey("activity", "p-1", "current"))).toBeUndefined();
  });

  it("keeps a retried save out of the week: lines without a server identity stay unlisted", () => {
    const units = [
      {
        id: "p-1",
        kind: "product" as const,
        columns: {
          currentWeek: {
            items: [
              { text: "Kept by the report", stableId: "s-1" },
              { text: "Mine, still unsaved", stableId: null },
              { text: "Mine too, unsaved" },
            ],
          },
          nextWeek: { items: [] },
        },
      },
    ];
    const index = weekEntryTextsIndex(units);
    expect(index.get(weekEntryTextsKey("product", "p-1", "current"))).toEqual([
      "kept by the report",
    ]);
  });
});
