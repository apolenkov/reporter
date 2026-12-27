// The lead-day run's machinery: one width's walk counts the presses of every
// step and writes one screenshot and the TSV rows around each action. A
// saved entry must keep its input in place. Other anchors are recorded when
// present on both sides of the action.
import assert from "node:assert/strict";
import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { type BrowserSnapshot, command, refsByRole, snapshot } from "../../lead-form/browser.js";
import { scopeSnapshot, waitClosed, waitScope } from "../../lead-form/helpers.js";
import { waitSnapshot } from "../../lead-form/overview/wait-snapshot.js";
import { RU } from "../../lead-form/tests/circle/ru-labels.js";
import { entryForm, entryLine, type EntryWeek } from "./lead-day-labels.js";
import {
  type Anchors,
  anchors,
  hoverCard,
  markProbe,
  px,
  type Rect,
  roundPercent,
} from "./lead-day-probe.js";

const TSV_HEADER = ["width", "step", "action", "measure", "before", "after", "difference"].join(
  "\t",
);

export async function createTsv(file: string): Promise<void> {
  await writeFile(file, `${TSV_HEADER}\n`, "utf8");
}

export interface Scope {
  readonly role: string;
  readonly name: string | RegExp;
}

export interface StepPlan {
  readonly action: string;
  readonly fieldLabel?: string;
  readonly hover?: boolean;
  readonly work: () => Promise<readonly (readonly string[])[]>;
}

interface DayRunOptions {
  readonly directory: string;
  readonly file: string;
  readonly width: number;
}

export interface DayRun {
  readonly width: number;
  readonly rows: number;
  findRef: (role: string, name?: string | RegExp, inside?: Scope) => Promise<string>;
  tap: (ref: string) => Promise<void>;
  pressKey: (key: string) => Promise<void>;
  fill: (ref: string, text: string) => Promise<void>;
  clickRole: (
    role: string,
    name: string,
    opts?: { inside?: Scope; probe?: string },
  ) => Promise<void>;
  clickWhenShown: (name: string, inside?: Scope) => Promise<readonly (readonly string[])[]>;
  typeEntry: (unit: string, week: EntryWeek, text: string) => Promise<void>;
  fillField: (inside: Scope, label: RegExp, text: string) => Promise<void>;
  showsField: (inside: Scope, label: RegExp) => Promise<boolean>;
  step: (index: number, plan: StepPlan) => Promise<void>;
}

interface Counter {
  add: () => void;
  value: () => number;
  reset: () => void;
}

interface Row {
  readonly measure: string;
  readonly was: string;
  readonly became: string;
  readonly diff: string;
}

/** The measure names of the four anchors, each read at its top and left edge. */
const RECT_ITEMS = [
  { name: "field-top", pick: (a: Anchors) => a.field, side: "top" },
  { name: "field-left", pick: (a: Anchors) => a.field, side: "left" },
  { name: "button-top", pick: (a: Anchors) => a.button, side: "top" },
  { name: "button-left", pick: (a: Anchors) => a.button, side: "left" },
  { name: "card-header-top", pick: (a: Anchors) => a.header, side: "top" },
  { name: "card-header-left", pick: (a: Anchors) => a.header, side: "left" },
  { name: "tabs-top", pick: (a: Anchors) => a.tabs, side: "top" },
  { name: "tabs-left", pick: (a: Anchors) => a.tabs, side: "left" },
] as const;

interface RectItem {
  readonly name: string;
  readonly pick: (a: Anchors) => Rect | null;
  readonly side: "top" | "left";
}

function rectRow(item: RectItem, before: Anchors, after: Anchors): Row | null {
  const was = item.pick(before);
  const became = item.pick(after);
  if (was === null || became === null) return null;
  return {
    measure: item.name,
    was: px(was[item.side]),
    became: px(became[item.side]),
    diff: px(became[item.side] - was[item.side]),
  };
}

const rectRows = (before: Anchors, after: Anchors): Row[] =>
  RECT_ITEMS.map((item) => rectRow(item, before, after)).filter((row) => row !== null);

function baseRows(before: Anchors, after: Anchors, presses: number): Row[] {
  return [
    { measure: "focus", was: before.focus, became: after.focus, diff: "—" },
    { measure: "presses", was: "0", became: String(presses), diff: String(presses) },
    {
      measure: "scroll",
      was: String(before.scrollY),
      became: String(after.scrollY),
      diff: String(after.scrollY - before.scrollY),
    },
  ];
}

function hoverRows(before: Anchors, hovered: Anchors): Row[] {
  const opacity =
    before.headerOpacity === null || hovered.headerOpacity === null
      ? []
      : [
          {
            measure: "hover-header-opacity",
            was: String(before.headerOpacity),
            became: String(hovered.headerOpacity),
            diff: String(roundPercent(hovered.headerOpacity - before.headerOpacity)),
          },
        ];
  return [
    {
      measure: "hover-hidden-buttons",
      was: String(before.hiddenButtons),
      became: String(hovered.hiddenButtons),
      diff: String(hovered.hiddenButtons - before.hiddenButtons),
    },
    {
      measure: "hover-hidden-names",
      was: before.hiddenNames,
      became: hovered.hiddenNames,
      diff: "—",
    },
    ...opacity,
  ];
}

const noteRow = (note: readonly string[]): Row => ({
  measure: note[0] ?? "note",
  was: note[1] ?? "—",
  became: note[2] ?? "—",
  diff: note[3] ?? "—",
});

const inScope = (data: BrowserSnapshot, inside?: Scope): BrowserSnapshot =>
  inside === undefined ? data : scopeSnapshot(data, inside.role, inside.name);

const createCounter = (): Counter => {
  let count = 0;
  return {
    add: (): void => {
      count += 1;
    },
    value: (): number => count,
    reset: (): void => {
      count = 0;
    },
  };
};

/** Pointer work; every press passes here, so a step can count its presses. */
const createInput = (counter: Counter): Pick<DayRun, "tap" | "pressKey" | "fill"> => ({
  tap: async (ref) => {
    counter.add();
    await command(["click", ref]);
  },
  pressKey: async (key) => {
    counter.add();
    await command(["press", key]);
  },
  fill: async (ref, text) => {
    counter.add();
    await command(["fill", ref, text]);
  },
});

/** Role-and-name lookups on the latest snapshot, page-wide or inside a scope. */
const createFinder = (): Pick<DayRun, "findRef" | "showsField"> => ({
  findRef: async (role, name, inside) => {
    const data = await waitSnapshot(
      (observed) => refsByRole(inScope(observed, inside), role, name).length > 0,
      `Expected ${role}: ${String(name)}`,
    );
    const [ref] = refsByRole(inScope(data, inside), role, name);
    assert(ref !== undefined, `Missing ${role}: ${String(name)}`);
    return ref;
  },
  showsField: async (inside, label) =>
    refsByRole(inScope(await snapshot(), inside), "textbox", label).length > 0,
});

/** Click work; each action marks its control as the probe before pressing. */
function createClicks(
  input: Pick<DayRun, "tap">,
  finder: Pick<DayRun, "findRef">,
): Pick<DayRun, "clickRole" | "clickWhenShown"> {
  const { tap } = input;
  const { findRef } = finder;
  return {
    clickRole: async (role, name, opts = {}) => {
      if (opts.probe !== undefined) await markProbe(opts.probe);
      await tap(await findRef(role, name, opts.inside));
    },
    clickWhenShown: async (name, inside) => {
      const found = refsByRole(inScope(await snapshot(), inside), "button", name).at(0);
      if (found === undefined) {
        return [["button", "none", "none", "0"]];
      }
      await markProbe(`button[aria-label=${JSON.stringify(name)}]`);
      await tap(found);
      return [];
    },
  };
}

/** Work inside open forms. */
function createForms(
  input: Pick<DayRun, "tap" | "fill">,
  finder: Pick<DayRun, "findRef">,
): Pick<DayRun, "typeEntry" | "fillField"> {
  const { tap, fill } = input;
  const { findRef } = finder;
  return {
    // The quick-entry line opens a small form on focus; the save button of
    // that form is the press the journey uses, as in the Russian steps.
    typeEntry: async (unit, week, text) => {
      const line = entryLine(unit, week);
      const form: Scope = { role: "form", name: entryForm(unit, week) };
      await markProbe(`[aria-label=${JSON.stringify(line)}]`);
      await tap(await findRef("textbox", line));
      await command(["keyboard", "type", text]);
      await waitScope(form);
      await tap(await findRef("button", RU.save, form));
      await waitClosed(form);
    },
    fillField: async (inside, label, text) => {
      await fill(await findRef("textbox", label, inside), text);
    },
  };
}

interface Ledger {
  readonly options: DayRunOptions;
  readonly counter: Counter;
  readonly written: { value: number };
}

async function beforeStep(plan: StepPlan): Promise<Anchors> {
  if (plan.fieldLabel !== undefined) {
    const selector = `main textarea[aria-label=${JSON.stringify(plan.fieldLabel)}]`;
    await command([
      "eval",
      `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block: 'center', behavior: 'instant'})`,
    ]);
    await markProbe(selector);
  }
  return await anchors(plan.fieldLabel);
}

function checkField(plan: StepPlan, before: Anchors, after: Anchors): void {
  if (plan.fieldLabel === undefined) return;
  assert(before.field && after.field, `Missing entry field: ${plan.fieldLabel}`);
  const dx = after.field.left - before.field.left;
  const dy = after.field.top - before.field.top;
  assert(
    Math.abs(dx) <= 1 && Math.abs(dy) <= 1,
    `${plan.action} moved the field by (${String(dx)}, ${String(dy)})px`,
  );
}

/** One step: reads the anchors, acts, shoots, hovers, appends its rows. */
async function walkStep(ledger: Ledger, index: number, plan: StepPlan): Promise<void> {
  const { options, counter, written } = ledger;
  counter.reset();
  const stepId = String(index).padStart(2, "0");
  const before = await beforeStep(plan);
  const notes = await plan.work();
  const after = await anchors(plan.fieldLabel);
  await command([
    "screenshot",
    "--full",
    join(options.directory, `lead-day-${String(options.width)}-${stepId}.png`),
  ]);
  const hovered = plan.hover === false ? null : await hoverCard(before);
  const rows = [
    ...rectRows(before, after),
    ...baseRows(before, after, counter.value()),
    ...(hovered === null ? [] : hoverRows(before, hovered)),
    ...notes.map(noteRow),
  ];
  const text = rows
    .map((row) =>
      [String(options.width), stepId, plan.action, row.measure, row.was, row.became, row.diff].join(
        "\t",
      ),
    )
    .join("\n");
  await appendFile(options.file, `${text}\n`, "utf8");
  written.value += rows.length;
  checkField(plan, before, after);
}

/** One width's walk: presses counted, rows written, shots named by the step. */
export function createDayRun(options: DayRunOptions): DayRun {
  const counter = createCounter();
  const written = { value: 0 };
  const input = createInput(counter);
  const finder = createFinder();
  const ledger: Ledger = { options, counter, written };
  return {
    width: options.width,
    get rows() {
      return written.value;
    },
    ...input,
    ...finder,
    ...createClicks(input, finder),
    ...createForms(input, finder),
    step: (index, plan) => walkStep(ledger, index, plan),
  };
}
