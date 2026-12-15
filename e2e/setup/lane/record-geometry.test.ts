import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

import { RECORD_GEOMETRY_SCRIPT } from "../../lead-form/overview/record-geometry.js";

const pageScript = `
  import assert from 'node:assert/strict';
  const [offset, fontSize] = process.argv.slice(2);
  const document = { documentElement: {}, querySelectorAll: () => [] };
  const innerWidth = 1280, innerHeight = 400;
  function getComputedStyle(element) {
    assert.equal(element, document.documentElement);
    return { fontSize, getPropertyValue(name) {
      assert.equal(name, '--sticky-toolbar-offset');
      return offset;
    } };
  }
  process.stdout.write(String(${RECORD_GEOMETRY_SCRIPT}.stickyOffset));
`;

for (const [offset, fontSize, expected] of [
  ["4.125rem", "16px", 66],
  ["4.125rem", "20px", 82.5],
  [" 66px ", "20px", 66],
  ["", "20px", 0],
  ["2em", "16px", Number.NaN],
  ["5vh", "16px", Number.NaN],
  ["10%", "16px", Number.NaN],
  ["calc(1rem + 2px)", "16px", Number.NaN],
] as const) {
  void test(`Record geometry measures ${JSON.stringify(offset)} at a ${fontSize} root in CSS pixels`, () => {
    const actual = execFileSync(process.execPath, ["--input-type=module", "-", offset, fontSize], {
      input: pageScript,
      encoding: "utf8",
    });
    assert.equal(actual, String(expected));
  });
}
