// The lead-day run's machinery: one width's walk counts the presses of every
// step and writes one screenshot and the TSV rows around each action. A
// measure whose element is missing on either side writes no row; a step whose
// control never arrives fails through the shared snapshot waits, so only an
// unfulfilled step can stop the run while every shift stays a line. Clicks,
// keys and fills go through the counted input, so each step reports how many
// presses it took.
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

const TSV_HEADER = [
  "ширина", // allow-cyrillic: TSV column names are the file format
  "шаг", // allow-cyrillic: TSV column names are the file format
  "действие", // allow-cyrillic: TSV column names are the file format
  "мера", // allow-cyrillic: TSV column names are the file format
  "до", // allow-cyrillic: TSV column names are the file format
  "после", // allow-cyrillic: TSV column names are the file format
  "разница", // allow-cyrillic: TSV column names are the file format
].join("\t");

export async function createTsv(file: string): Promise<void> {
  await writeFile(file, `${TSV_HEADER}\n`, "utf8");
}

export interface Scope {
  readonly role: string;
  readonly name: string | RegExp;
}

export interface StepPlan {
  readonly action: string;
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
  { name: "поле-верх", pick: (a: Anchors) => a.field, side: "top" }, // allow-cyrillic: TSV item names are the file format
  { name: "поле-лево", pick: (a: Anchors) => a.field, side: "left" }, // allow-cyrillic: TSV item names are the file format
  { name: "кнопка-верх", pick: (a: Anchors) => a.button, side: "top" }, // allow-cyrillic: TSV item names are the file format
  { name: "кнопка-лево", pick: (a: Anchors) => a.button, side: "left" }, // allow-cyrillic: TSV item names are the file format
  { name: "шапка-карточки-верх", pick: (a: Anchors) => a.header, side: "top" }, // allow-cyrillic: TSV item names are the file format
  { name: "шапка-карточки-лево", pick: (a: Anchors) => a.header, side: "left" }, // allow-cyrillic: TSV item names are the file format
  { name: "вкладки-верх", pick: (a: Anchors) => a.tabs, side: "top" }, // allow-cyrillic: TSV item names are the file format
  { name: "вкладки-лево", pick: (a: Anchors) => a.tabs, side: "left" }, // allow-cyrillic: TSV item names are the file format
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
    { measure: "фокус", was: before.focus, became: after.focus, diff: "—" }, // allow-cyrillic: TSV item names and values are report text
    { measure: "нажатия", was: "0", became: String(presses), diff: String(presses) }, // allow-cyrillic: TSV item names are the file format
    {
      measure: "скролл", // allow-cyrillic: TSV item names are the file format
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
            measure: "ховер-прозрачность-шапки", // allow-cyrillic: TSV item names are the file format
            was: String(before.headerOpacity),
            became: String(hovered.headerOpacity),
            diff: String(roundPercent(hovered.headerOpacity - before.headerOpacity)),
          },
        ];
  return [
    {
      measure: "ховер-скрытых-кнопок", // allow-cyrillic: TSV item names are the file format
      was: String(before.hiddenButtons),
      became: String(hovered.hiddenButtons),
      diff: String(hovered.hiddenButtons - before.hiddenButtons),
    },
    {
      measure: "ховер-скрытые-имена", // allow-cyrillic: TSV item names are the file format
      was: before.hiddenNames,
      became: hovered.hiddenNames,
      diff: "—", // allow-cyrillic: report separator
    },
    ...opacity,
  ];
}

const noteRow = (note: readonly string[]): Row => ({
  measure: note[0] ?? "заметка", // allow-cyrillic: TSV item names are report text
  was: note[1] ?? "—",
  became: note[2] ?? "—",
  diff: note[3] ?? "—", // allow-cyrillic: report separator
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
        return [["кнопка", "нет", "нет", "0"]]; // allow-cyrillic: report value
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

/** One step: reads the anchors, acts, shoots, hovers, appends its rows. */
async function walkStep(ledger: Ledger, index: number, plan: StepPlan): Promise<void> {
  const { options, counter, written } = ledger;
  counter.reset();
  const stepId = String(index).padStart(2, "0");
  const before = await anchors();
  const notes = await plan.work();
  const after = await anchors();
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
