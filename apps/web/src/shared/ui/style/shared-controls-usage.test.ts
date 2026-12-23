import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const WEB_SRC = path.resolve(import.meta.dirname, "../../..");
// Two period policy checkboxes are still drawn by hand, one in each file.
const PENDING = new Set(["settings-periods-fields-cycle.tsx", "settings-periods-sub-tab.tsx"]);
// Not tied to the tag: an arrow handler before `type` holds a ">" that would end such a match.
const RAW_CHECKBOX = /type=\{?"checkbox"/u;

function screensMatching(pattern: RegExp): string[] {
  return readdirSync(WEB_SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .filter((file) => !PENDING.has(path.basename(file)))
    .filter((file) => pattern.test(readFileSync(path.join(WEB_SRC, file), "utf8")));
}

describe("shared form controls", () => {
  it("draws every checkbox with the shared Checkbox", () => {
    expect(screensMatching(RAW_CHECKBOX)).toEqual([]);
  });

  it("sees a checkbox whose handler stands before its type", () => {
    expect('<input onChange={(e) => save(e)} type="checkbox" />').toMatch(RAW_CHECKBOX);
  });

  it("draws the search field with the shared Input", () => {
    expect(screensMatching(/<input\b[\s\S]{0,200}?type="search"/u)).toEqual([]);
  });

  // The decorative border is about 1.5:1; an outline button keeps the field border.
  it("never gives an outline Button the decorative border", () => {
    expect(
      screensMatching(
        /<Button\b(?=[^<]*?variant="outline")[^<]*?[\s"`]border-(?:border\b|\[var\(--color-border)/u,
      ),
    ).toEqual([]);
  });

  it("bounds the hand-drawn menu and verdict buttons with the field border", () => {
    expect(screensMatching(/<SheetTrigger\b[^<]*?border-\[var\(--color-border\)\]/u)).toEqual([]);
    expect(
      screensMatching(/_BUTTON_CLASSNAME =\s*"[^"]*border-\[var\(--color-border\)\]/u),
    ).toEqual([]);
  });
});
