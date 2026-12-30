import assert from "node:assert/strict";
import test, { mock } from "node:test";

import { SAVE_STATUS } from "../../lead-form/tests/circle/ru-labels.js";
import { pressedIs } from "../../screens/audit/layout-probe.js";
import { LEAD_FORM_FIXTURE } from "../fixture-data.js";
import { pageValue } from "./page-value.js";

const record = 'O\'Neil "week" \\ % \n <draft> 🌿';
const actions: string[][] = [];

function unexpected(): never {
  throw new Error("Unexpected page operation");
}

mock.module("../../lead-form/browser.js", {
  exports: {
    command(args: string[]) {
      actions.push(args);
      return Promise.resolve({ result: "" });
    },
    snapshot: () => Promise.resolve({ snapshot: record, refs: {} }),
    fill: unexpected,
    findRole: unexpected,
    getAttr: unexpected,
    getText: unexpected,
    getUrl: unexpected,
    headSession: unexpected,
    isVisible: unexpected,
    open: unexpected,
    openAsNewVisitor: unexpected,
    refsByRole: unexpected,
    reload: unexpected,
    waitText: unexpected,
  },
});

const { assertStatusFocused } = await import("../../lead-form/completion.fixtures.js");
const { openProductPanel } = await import("../../lead-form/tests/circle/ru-shot-steps.js");
const { waitSaved } = await import("../../screens/audit/lead-day-probe.js");

// Decode only the data positions. Never execute a script assembled by the journey.
function dataOf(script: string): unknown[] {
  const expression = /JSON\.parse\(decodeURIComponent\("((?:%[a-f0-9]{2})+)"\)\)/gu;
  return Array.from(script.matchAll(expression), ([, encoded]) => {
    assert.ok(encoded);
    const value: unknown = JSON.parse(decodeURIComponent(encoded));
    return value;
  });
}

void test("one data expression preserves text, lists, separators and an empty field", () => {
  for (const value of [record, ["a\u2028b", "a\u2029b", "plain", ""], null]) {
    const script = pageValue(value);
    assert.match(script, /^JSON\.parse\(decodeURIComponent\("(?:%[a-f0-9]{2})+"\)\)$/u);
    assert.deepEqual(dataOf(script), [value]);
  }
});

void test("focus and both product panel commands pass their labels as data", async () => {
  actions.length = 0;
  await assertStatusFocused(record);
  await openProductPanel("test", record);
  const [focus, wait, select] = actions;
  assert.deepEqual(focus?.slice(0, 2), ["wait", "--fn"]);
  assert.deepEqual(wait?.slice(0, 2), ["wait", "--fn"]);
  assert.equal(select?.[0], "eval");
  assert.deepEqual(dataOf(focus[2] ?? ""), [record]);
  assert.deepEqual(dataOf(wait[2] ?? ""), [LEAD_FORM_FIXTURE.productName]);
  assert.deepEqual(dataOf(select[1] ?? ""), [LEAD_FORM_FIXTURE.productName]);
});

void test("the pressed toggle receives a normalized label with quotes", () => {
  assert.deepEqual(dataOf(pressedIs("Week\u00A0  'two'")), ["Week 'two'"]);
});

void test("the two save waits carry both status lists and the count pattern", async () => {
  actions.length = 0;
  await waitSaved();
  const { saved, savedAtPrefix, unsettled, unsettledCount } = SAVE_STATUS;
  const waits = actions.filter(([operation]) => operation === "wait");
  assert.deepEqual(
    waits.map((args) => dataOf(args[2] ?? "")),
    [
      [unsettled, unsettledCount],
      [saved, savedAtPrefix, unsettled, unsettledCount],
    ],
  );
});
