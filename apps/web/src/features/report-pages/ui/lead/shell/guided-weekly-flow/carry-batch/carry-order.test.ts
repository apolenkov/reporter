import { expect, it } from "vitest";

import { orderCarryRows } from "./carry-order";

const LAST_WEEK = 20;
const EARLIER = 10;
const UNITS = ["product:b", "product:a", "activity:c"];

function row(name: string, overrides: Partial<Parameters<typeof orderCarryRows>[0][number]> = {}) {
  return {
    stableId: `0190000${name}-0000-7000-8000-000000000000`,
    unitKey: "product:b",
    weekStart: LAST_WEEK,
    priorityRank: null,
    ...overrides,
  };
}

it("orders by week, then as the week page lists its cards, then priority, then entry", () => {
  const older = row("1", { weekStart: EARLIER, priorityRank: 1 });
  const activity = row("2", { unitKey: "activity:c", priorityRank: 1 });
  const secondProduct = row("3", { unitKey: "product:a" });
  const entered = row("4");
  const enteredLater = row("5");
  const priority = row("6", { priorityRank: 1 });
  const unknownUnit = row("0", { unitKey: "product:gone" });
  const expected = [priority, entered, enteredLater, secondProduct, activity, unknownUnit, older];
  expect(
    orderCarryRows(
      [older, unknownUnit, enteredLater, activity, secondProduct, priority, entered],
      UNITS,
    ),
  ).toEqual(expected);
  expect(orderCarryRows(expected.toReversed(), UNITS)).toEqual(expected);
});

it("moves nothing when a row leaves and puts older weeks at the bottom", () => {
  const shown = [row("1", { priorityRank: 1 }), row("2"), row("3", { unitKey: "product:a" })];
  const older = [row("0", { weekStart: EARLIER, priorityRank: 1 }), row("4", { weekStart: 5 })];
  expect(orderCarryRows([...older, ...shown], UNITS)).toEqual([...shown, ...older]);
  expect(
    orderCarryRows(
      [shown[2], shown[0]].filter((item) => item !== undefined),
      UNITS,
    ),
  ).toEqual([shown[0], shown[2]]);
});
