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
  it("moves editable text under the controls only in narrow week columns", () => {
    const row = rules().find(
      (rule) =>
        rule.selector.includes(".overview-record-trigger") &&
        atRuleParams(rule) === "overview (width < 16rem)",
    );
    expect(row?.toString()).toContain("flex: 0 0 100%");
    expect(row?.toString()).toContain("order: var(--week-title-order, 0)");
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
    const [answers] = rules().filter((rule) =>
      rule.selector.endsWith('.overview-record[data-overview-answers="true"]'),
    );

    expect(answers?.toString()).toContain("margin-inline-start: 0");
  });

  it("starts a note under a record where the text of the record starts", () => {
    const [note] = rules().filter((rule) => rule.selector.endsWith(".overview-record > p"));

    expect(note?.selector).toContain('[data-overview-variant="week-page"]');
    expect(note?.toString()).toContain(
      "padding-inline: calc(var(--touch-target-min) + 0.5rem) 0.75rem",
    );
  });
});

it("keeps the phone bar pinned during entry and leaves room for the focused field", () => {
  const actions = rules().filter((rule) => rule.selector.endsWith(".lead-week-actions"));
  expect(actions.map((rule) => rule.selector)).toEqual([".lead-week-actions"]);
  const field = rules().find((rule) => rule.selector.endsWith("[data-overview-focus]"));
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

it("reserves two status controls only for rows that have both controls", () => {
  const note = rules().find(
    (rule) =>
      rule.selector.endsWith(".overview-record:has(.overview-status-buttons) > p") &&
      atRuleParams(rule) === "(width >= 48rem)",
  );
  expect(rules().some((rule) => rule.selector.endsWith("ol .overview-record > p"))).toBe(false);
  if (!note) throw new Error("Missing note alignment");
  expect(atRuleParams(note)).toBe("(width >= 48rem)");
  expect(note.toString()).toContain("2 * var(--touch-target-min");
  expect(note.toString()).toContain("+ 0.5rem");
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
  const narrow = rules().filter((rule) =>
    rule.selector.includes('data-overview-focus^="clarify:"]'),
  );
  const title = narrow.find((rule) => rule.selector.endsWith(".overview-record-trigger"));
  const note = narrow.find((rule) => rule.selector.endsWith("> p"));
  expect(title?.toString()).toContain("flex: 0 0 100%");
  expect(title?.toString()).toContain("order: var(--week-title-order, 0)");
  const flow = rules().find((rule) => rule.toString().includes("reading-flow: flex-visual"));
  expect(flow?.selector).toBe('[data-overview-variant="week-page"] .overview-record');
  expect(flow && atRuleParams(flow)).toBe("(reading-flow: flex-visual)");
  expect(flow?.toString()).toContain("--week-title-order: 1");
  expect(title && atRuleParams(title)).toBe("overview (width < 24rem)");
  expect(note?.toString()).toContain("padding-inline: 0");
});
