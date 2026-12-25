import assert from "node:assert/strict";

import { command, findRole, openAsNewVisitor, refsByRole } from "../../browser.js";
import { centerControl } from "../../focus.js";
import { oneRef, scopedRef, waitScope, waitSnapshot } from "../../helpers.js";
import { RU, WEEK_HEADING } from "./ru-labels.js";

const MAX_KEY_STEPS = 250;

/** A named container; `css` finds the same element from page-side scripts. */
export interface Area {
  readonly role: string;
  readonly name: string;
  readonly css: string;
}

interface Target {
  readonly role: string;
  readonly name: string;
  readonly area?: Area;
}

/** What differs between a pointer journey and a keyboard-only one. */
export interface Input {
  readonly focus: (field: Target) => Promise<void>;
  readonly activate: (target: Target) => Promise<void>;
  readonly choose: (menuItem: string) => Promise<void>;
  readonly saveEntry: (form: Area) => Promise<void>;
  readonly extendText: (original: string, addition: string) => Promise<void>;
}

async function targetRef({ role, name, area }: Target): Promise<string> {
  if (area) return scopedRef(area, role, { name });
  const data = await waitSnapshot(
    (observed) => refsByRole(observed, role, name).length === 1,
    `Expected one ${role}: ${name}`,
  );
  return oneRef(data, role, name);
}

async function click(target: Target): Promise<void> {
  const ref = await targetRef(target);
  await centerControl(ref);
  await command(["click", ref]);
}

export const POINTER: Input = {
  focus: click,
  activate: click,
  choose: async (menuItem) => {
    await findRole("menuitem", menuItem, { action: "click" });
  },
  saveEntry: (form) => click({ role: "button", name: RU.save, area: form }),
  extendText: async (original, addition) => {
    const field = await targetRef({ role: "textbox", name: RU.textEditor });
    await command(["fill", field, `${original}${addition}`]);
    // Leaving the field saves it, as a click elsewhere on the page does.
    const data = await waitScope(WEEK_HEADING);
    await command(["click", oneRef(data, WEEK_HEADING.role, WEEK_HEADING.name)]);
  },
};

function focusedScript({ name, area }: Target): string {
  // Dictionaries hold no-break spaces, which the page side collapses as well.
  const expected = name.replaceAll(/\s+/gu, " ").trim();
  const inside = area ? `element.closest(${JSON.stringify(area.css)}) !== null` : "true";
  return String.raw`(() => {
    const element = document.activeElement;
    if (!element) return false;
    const label = element.getAttribute('aria-label') ?? element.textContent ?? '';
    return label.replace(/\s+/g, ' ').trim() === ${JSON.stringify(expected)} && ${inside};
  })()`;
}

/** Walks the focus order by real key presses; fails if the target is unreachable. */
async function pressUntilFocused(key: string, target: Target, remaining: number): Promise<void> {
  const { result } = await command(["eval", focusedScript(target)]);
  if (result === true) return;
  assert(remaining > 0, `The keyboard never reached ${target.role}: ${target.name}`);
  await command(["press", key]);
  await pressUntilFocused(key, target, remaining - 1);
}

async function tabTo(target: Target): Promise<void> {
  // Resolving first waits for the control, so the walk starts on a ready page.
  await targetRef(target);
  await pressUntilFocused("Tab", target, MAX_KEY_STEPS);
}

export const KEYBOARD: Input = {
  focus: tabTo,
  activate: async (target) => {
    await tabTo(target);
    await command(["press", "Enter"]);
  },
  choose: async (menuItem) => {
    const item = { role: "menuitem", name: menuItem };
    await targetRef(item);
    await pressUntilFocused("ArrowDown", item, MAX_KEY_STEPS);
    await command(["press", "Enter"]);
  },
  // The entry line keeps the focus while typing, and Enter saves it.
  saveEntry: async () => {
    await command(["press", "Enter"]);
  },
  // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
  extendText: async (_original, addition) => {
    await command(["wait", "--fn", focusedScript({ role: "textbox", name: RU.textEditor })]);
    await command(["press", "End"]);
    await command(["keyboard", "type", addition]);
    await command(["press", "Enter"]);
  },
};

/** The sign-in page, visited without a language choice, so it speaks Russian. */
export async function signInAsLead(input: Input): Promise<void> {
  await openAsNewVisitor("/?stay=1");
  await input.activate({ role: "link", name: RU.roles.lead });
  await waitScope(WEEK_HEADING);
}
