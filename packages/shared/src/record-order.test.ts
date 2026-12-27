import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { compareReportRecords, recordIdSequence } from "./record-order.js";

afterEach(() => {
  vi.restoreAllMocks();
});

it("keeps ten pasted records in input order at one clock tick and across a rollback", () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
  const next = recordIdSequence({});
  const pasted = Array.from({ length: 10 }, (_, index) => next(index));
  clock.mockReturnValue(1);
  const batch = [...pasted, next(pasted.length)];
  expect(new Set(batch).size).toBe(11);
  expect(batch).toEqual(batch.toSorted());
  for (const id of batch) expect(z.uuid().safeParse(id).success).toBe(true);
});

it("uses the entire section as a floor after reopening on a slower device", () => {
  const upper = "f1234567-89ab-7fff-bfff-ffffffffffff";
  const next = recordIdSequence({
    items: [{ stableId: "ffffffff-ffff-4fff-bfff-ffffffffffff" }],
    risks: [{ stableId: upper }],
    decisions: [{ stableId: "f0000000-0000-7001-8000-000000000000" }],
  });
  expect(next(0).startsWith("f1234567-89ac-7000-")).toBe(true);
});

it("sorts priorities first, then legacy and new IDs, leaving unnamed rows at the end", () => {
  const ranked = { priorityRank: 1, stableId: "01990000-0000-7000-8000-000000000001" };
  const records = [
    "00000000-0000-4000-8000-000000000001",
    "ffffffff-ffff-4fff-bfff-ffffffffffff",
    "01900000-0000-7000-8000-000000000001",
    "01900000-0000-7001-8000-000000000002",
  ].map((stableId) => ({ stableId }));
  const expected = [ranked, ...records, {}];
  expect(expected.toReversed().toSorted(compareReportRecords)).toEqual(expected);
  expect(compareReportRecords({}, {})).toBe(0);
  expect(compareReportRecords(ranked, ranked)).toBe(0);
  expect(compareReportRecords({}, ranked)).toBeGreaterThan(0);
  expect(compareReportRecords({}, { stableId: ranked.stableId })).toBeGreaterThan(0);
});

it("compares the bytes of UUIDv7 regardless of the input letter case", () => {
  const older = { stableId: "01900000-0000-700a-8000-000000000001" };
  const newer = { stableId: "01900000-0000-700B-8000-000000000002" };
  expect([newer, older].toSorted(compareReportRecords)).toEqual([older, newer]);
});

it("refuses to wrap the largest timestamp back to the start", () => {
  const next = recordIdSequence({
    decisions: [{ stableId: "ffffffff-ffff-7fff-bfff-ffffffffffff" }],
  });
  expect(() => next(0)).toThrow(RangeError);
});
