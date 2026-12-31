import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import postcss, { type Container, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/styles/lead-week.css"), "utf8");

function rules(): readonly Rule[] {
  const found: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    found.push(rule);
  });
  return found;
}

function atRuleParams(rule: Rule): string {
  const parent: Container["parent"] = rule.parent;
  return parent?.type === "atrule" && "params" in parent ? String(parent.params) : "";
}

describe("lead-week.css", () => {
  it("puts the title first and gives it the full text cell on a phone", () => {
    const title = rules().find(
      (rule) => rule.selector === ".week-record-row .overview-record-trigger",
    );
    expect(title?.toString()).toContain("display: block");
    expect(title?.toString()).not.toContain("order:");
    const field = rules().find(
      (rule) => rule.selector === ".week-record-row [data-overview-inline-editor]",
    );
    expect(field?.toString()).toContain("inline-size: 100%");
  });

  it("floats actions above a row without taking text width on precise pointers", () => {
    const quiet = rules().find(
      (rule) =>
        rule.selector.includes(".overview-record:not(:hover") &&
        rule.selector.includes(".week-record-tools"),
    );
    if (!quiet) throw new Error("Missing resting actions");
    expect(atRuleParams(quiet)).toContain(
      "(hover: hover) and (pointer: fine) and (not (any-pointer: coarse))",
    );
    const floating = rules().find(
      (rule) => rule.selector === ".week-record-tools" && atRuleParams(rule),
    );
    expect(floating?.toString()).toContain("position: absolute");
    expect(floating?.toString()).toContain("inset-block-end: 100%");
    expect(quiet.selector).not.toContain("overview-status-buttons");
    expect(quiet.selector).not.toContain("[data-review-discussion]");
    expect(quiet.selector).toContain(':not(:focus-within, :has([aria-expanded="true"]))');
    expect(quiet.toString()).toContain("opacity: 0");
    expect(quiet.toString()).toContain("pointer-events: none");
    expect(quiet.toString()).not.toMatch(/display:|visibility:/u);
  });

  it("reserves room above the first row before hover and keeps actions on one line", () => {
    const space = rules().find((rule) => rule.selector.endsWith("div:has(textarea) + ol"));
    if (!space) throw new Error("Missing space for the first toolbar");
    expect(space.toString()).toContain(
      "padding-block-start: calc(max(var(--touch-target-min), 2.75rem) + 1rem + 2px)",
    );
    expect(atRuleParams(space)).toContain("(hover: hover)");
    const tools = rules().find(
      (rule) => rule.selector === ".week-record-tools" && atRuleParams(rule),
    );
    expect(tools?.toString()).toContain("flex-wrap: nowrap");
    expect(tools?.toString()).toContain("overflow-x: auto");
    expect(tools?.toString()).toContain("scrollbar-width: thin");
  });

  it("uses the input surface for the hovered or focused week row", () => {
    const band = rules().find((rule) =>
      rule.selector.endsWith(":is(:hover, :focus-within)::before"),
    );
    expect(band?.toString()).toContain("background-color: var(--color-card)");
    expect(css).not.toContain(':has([data-editable="true"]):hover::before');
  });

  it("is imported by app.css", () => {
    const app = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

    expect(app).toContain('@import "./lead-week.css";');
  });

  it("shares the plain lead background across application pages", () => {
    const app = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    expect(app).toMatch(
      /\.operational-paper-shell > main#main-content\s*\{[^}]*background-color: var\(--color-surface-muted\);\s*background-image: none;/u,
    );
    expect(css).not.toContain("background-image:");
  });

  it("pins the phone actions only on a narrow screen that is tall enough", () => {
    const fixed = rules().filter((rule) => rule.toString().includes("position: fixed"));

    expect(fixed.map((rule) => rule.selector)).toEqual([".lead-week-actions"]);
    expect(fixed.map((rule) => atRuleParams(rule))).toEqual([
      "screen and (width < 48rem) and (height >= 32rem)",
    ]);
  });

  it("shares phone editor space equally and fills wrapped rows without splitting words", () => {
    const action = rules().find((rule) => rule.selector === ".lead-item-actions > button");
    expect(action && atRuleParams(action)).toBe("(width < 48rem)");
    expect(action?.toString()).toContain("flex: 1 1 calc(9ch + 2rem)");
    expect(action?.toString()).toContain("min-inline-size: min-content");
    expect(action?.toString()).toContain("white-space: normal");
  });

  it("keeps the feedback launcher clear of both phone action bars", () => {
    const local = rules().find((rule) => rule.selector.includes("agentation-toolbar"));
    expect(local?.selector).toContain(".lead-week-actions:not([data-menu-only])");
    expect(local?.selector).toContain(".lead-item-actions");
    // The launcher is 44px wide even when text grows. Only its edge inset scales.
    expect(local?.toString()).toContain("padding-right: calc(52px + 1.25rem)");
    expect(local && atRuleParams(local)).toContain("width < 48rem");
  });

  it("reserves the room under the phone actions in rem", () => {
    const [reportArea] = rules().filter((rule) =>
      rule.selector.startsWith(".lead-completion-scrollport"),
    );

    expect(reportArea?.toString()).toContain("padding-bottom: 5rem");
    expect(reportArea?.toString()).toContain("scroll-padding-bottom: 5rem");
    expect(reportArea?.toString()).toContain("overflow-anchor: none");
  });

  it("keeps the next entry steady when typing hides the phone row menus", () => {
    const styles = rules();
    const port = styles.find((rule) =>
      rule.selector.includes(".overview-week-columns textarea:focus"),
    );
    expect(port?.toString()).toContain(
      "scroll-padding-bottom: calc(5rem + env(safe-area-inset-bottom))",
    );
    const input = styles.find(
      (rule) => rule.selector === ".overview-week-columns textarea[data-overview-focus]",
    );
    expect(input?.toString()).toContain("scroll-margin-bottom: 0");
    const status = styles.find(
      (rule) =>
        rule.selector.endsWith("[data-record-status]") && rule.selector.includes("textarea"),
    );
    expect(status && atRuleParams(status)).toBe("overview (width < 18rem)");
    expect(status?.toString()).toContain("min-height: max(var(--touch-target-min), 1.75rem)");
  });

  it("gives the slides page the same room below the deck on a phone", () => {
    const [slidesPage] = rules().filter((rule) => rule.selector.startsWith(".lead-slides-page"));

    if (!slidesPage) throw new Error("Missing the slides-page room rule");
    expect(slidesPage.toString()).toContain("padding-bottom: 5rem");
    expect(atRuleParams(slidesPage)).toBe("screen and (width < 48rem) and (height >= 32rem)");
  });

  it("makes the week header sticky only from the wide breakpoint", () => {
    const sticky = rules().filter((rule) => rule.toString().includes("position: sticky"));

    expect(sticky.map((rule) => atRuleParams(rule))).toEqual(["(width >= 48rem)"]);
  });

  it("keeps a plan waiting for its answer inside the column", () => {
    const answers = rules().filter((rule) =>
      rule.selector.startsWith('[data-overview-answers="true"]'),
    );
    expect(
      answers.find((rule) => rule.selector.endsWith(".week-record-row > div"))?.toString(),
    ).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(
      answers.find((rule) => rule.selector.endsWith(".week-record-actions"))?.toString(),
    ).toContain("max-width: none");
  });

  it("starts a note under a record where the text of the record starts", () => {
    const text = rules().find(
      (rule) => rule.selector === ".week-record-row .overview-record-trigger",
    );
    expect(text?.toString()).toContain("padding-inline: 0.75rem");
    const notes = rules().find((rule) => rule.selectors.includes(".week-record-notes"));
    expect(notes?.selectors).toContain(
      ".overview-record .week-record-copy > :is(p, span:not(.sr-only))",
    );
    expect(notes?.toString()).toContain("padding-inline-start: 0.75rem");
    expect(css).not.toContain(".overview-record > p");
    expect(css).not.toContain("margin-inline-start: calc(var(--touch-target-min)");
  });
});

it("keeps the phone bar pinned during entry and leaves room for the focused field", () => {
  const actions = rules().filter((rule) => rule.selector.endsWith(".lead-week-actions"));
  expect(actions.map((rule) => rule.selector)).toEqual([".lead-week-actions"]);
  const field = rules().find((rule) => rule.selector === "[data-overview-focus]");
  expect(field?.toString()).toContain("scroll-margin-bottom: 1rem");
  expect(actions[0]?.toString()).toContain("safe-area-inset-bottom");
});

it("keeps the document scroll range clear of the sticky week heading", () => {
  const root = rules().find((rule) => rule.selector === ":root:has(.lead-week-header)");
  expect(root?.toString()).toContain("scroll-padding-top: var(--sticky-toolbar-offset)");
});

it("keeps slide editing controls above the pinned phone actions", () => {
  const root = rules().find((rule) => rule.selector.startsWith(":root:has(.lead-slides-page"));
  expect(root?.toString()).toContain("scroll-padding-bottom:");
  if (!root) throw new Error("Missing slide scroll range");
  expect(atRuleParams(root)).toBe("screen and (width < 48rem) and (height >= 32rem)");
});

it("keeps status controls aligned without moving the record note", () => {
  const status = rules().find(
    (rule) => rule.selector === ".week-record-actions .overview-status-buttons",
  );
  expect(status?.toString()).toContain("flex-shrink: 0");
  expect(status?.toString()).toContain("gap: 0.5rem");
  const pair = rules().find((rule) =>
    rule.selector.includes(".week-record-actions:has(.overview-status-buttons)"),
  );
  expect(pair?.toString()).toContain("flex-wrap: nowrap");
  expect(pair?.selector).not.toContain("[data-review-discussion]");
  expect(css).not.toContain(".overview-record:has(.overview-status-buttons) > p");
});

it("keeps the phone menu clear of the title without narrowing it at large text sizes", () => {
  const heading = rules().find((rule) => rule.selector === ".phone-unit-heading");
  expect(heading && atRuleParams(heading)).toBe("overview (width < 18rem)");
  expect(heading?.toString()).toContain("gap: 0.5rem");
  expect(heading?.toString()).toContain("padding: 0 0.375rem");
});

it("excludes the sticky action itself from the scroll clearance for content", () => {
  const action = rules().find(
    (rule) =>
      rule.selector === ".lead-week-header .lead-week-actions button" &&
      atRuleParams(rule) === "(width >= 48rem)",
  );
  expect(action?.toString()).toContain(
    "scroll-margin-top: calc(0px - var(--sticky-toolbar-offset))",
  );
});

it("leaves a full line for the title and its note beside a narrow review correction", () => {
  expect(css).not.toMatch(/\border\s*:/u);
  expect(css).not.toContain("reading-flow");
  const compact = rules().find((rule) => rule.selector.includes("data-week-static-status"));
  expect(compact?.selector).toContain("[data-week-static-status]:only-child");
  expect(compact && atRuleParams(compact)).toBe("record (width >= 14rem)");
  expect(compact?.toString()).toContain("grid-template-columns: minmax(0, 1fr) auto");
});
