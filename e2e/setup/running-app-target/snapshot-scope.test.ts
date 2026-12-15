import assert from "node:assert/strict";
import test from "node:test";

import {
  type BrowserSnapshot,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
} from "../../lead-form/overview/snapshot-scope.js";

const example: BrowserSnapshot = {
  snapshot: [
    '- region "Status overview":',
    '  - article "Primary product":',
    '    - group "Current week items":',
    '      - heading "Current week" [level=2, ref=e1]',
    '      - button "Update progress" [disabled=false, ref=e2]',
    '      - StaticText "Literal [ref=e3] text"',
    '  - article "Other product":',
    '    - button "Update progress" [ref=e3]',
    String.raw`- dialog "Edit \"quoted\" work":`,
    '  - textbox "Summary" [ref=e4]',
    '  - group "":',
    '    - button "Save" [ref=e5]',
  ].join("\n"),
  refs: {
    e1: { role: "heading", name: "Current week" },
    e2: { role: "button", name: "Update progress" },
    e3: { role: "button", name: "Update progress" },
    e4: { role: "textbox", name: "Summary" },
    e5: { role: "button", name: "Save" },
  },
};

void test("structural scopes retain combined-attribute descendant refs and exclude siblings", () => {
  const product = scopeSnapshot(example, "article", "Primary product");
  const current = scopeSnapshot(product, "group", "Current week items");
  assert.deepEqual(Object.keys(current.refs), ["e1", "e2"]);
  assert(!current.snapshot.includes("Other product"));
  assert.equal(scopeCount(example, "article", /product/u), 2);
  assert.deepEqual(
    scopeSnapshots(example, "article", /product/u).map((scope) => Object.keys(scope.refs)),
    [["e1", "e2"], ["e3"]],
  );
});

void test("scope names support quoted accessible names and unnamed structural groups", () => {
  const dialog = scopeSnapshot(example, "dialog", 'Edit "quoted" work');
  assert.deepEqual(Object.keys(dialog.refs), ["e4", "e5"]);
  assert.equal(scopeCount(dialog, "group", ""), 1);
  assert.equal(scopeCount(dialog, "alertdialog"), 0);
});

void test("missing and ambiguous scopes fail instead of inventing structural refs", () => {
  assert.throws(() => scopeSnapshot(example, "form", "Update progress"), /got 0/u);
  assert.throws(() => scopeSnapshot(example, "article"), /got 2/u);
});

void test("regexp scopes independently match every name without mutating caller state", () => {
  const data: BrowserSnapshot = {
    snapshot:
      '- button "Inspect" [ref=e1]\n- button "Inspect" [ref=e2]\n- button "Prefix Inspect" [ref=e3]',
    refs: {
      e1: { role: "button", name: "Inspect" },
      e2: { role: "button", name: "Inspect" },
      e3: { role: "button", name: "Prefix Inspect" },
    },
  };
  for (const flags of ["g", "gu", "y", "u"]) {
    const name = new RegExp("^Inspect$", flags);
    name.lastIndex = 3;
    for (const repeat of [0, 1]) {
      assert.equal(scopeCount(data, "button", name), 2, `${flags} call ${repeat}`);
      assert.deepEqual(
        scopeSnapshots(data, "button", name).map((scope) => Object.keys(scope.refs)),
        [["e1"], ["e2"]],
      );
      assert.equal(name.lastIndex, 3);
    }
    assert.throws(() => scopeSnapshot(data, "button", name), /got 2/u);
  }
  assert.equal(scopeCount(data, "button", /Inspect/g), 3);
  assert.equal(scopeCount(data, "button", /Inspect/y), 2);
});
