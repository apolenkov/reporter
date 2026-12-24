import assert from "node:assert/strict";

import { type BrowserSnapshot, command, findRole, refsByRole, snapshot } from "../../browser.js";
import { centerControl } from "../../focus.js";
import {
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  openEntry,
  scopedRef,
  scopeSnapshot,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";

export const SAVE_ROUTE = "**/trpc/*reports.saveDraft*";

export const REOPEN_ROUTE = "**/trpc/*leadForm.requestReopen*";

export const REQUEST_REOPEN_LABEL = "Request reopen";

export const ACTIVITY_FORM = {
  role: "form",
  name: `This week update for ${LEAD_FORM_FIXTURE.activityName}`,
};

// "Add item" opens the short contextual form; an existing item's details open
// the canonical editor (ACTIVITY_FORM).
export const ENTRY_TEXT = /^Add what happened — /u;

export const ADD_FORM = {
  role: "form",
  name: `Add item for ${LEAD_FORM_FIXTURE.activityName}, current week`,
};

export const WEEKLY_FORM = {
  role: "form",
  name: `Weekly fields for ${LEAD_FORM_FIXTURE.activityName}`,
};

export const ACTIVITY_ARTICLE = `Activity ${LEAD_FORM_FIXTURE.activityName}`;

export const WEEKLY_EDIT = `Edit weekly fields for ${LEAD_FORM_FIXTURE.activityName}`;

export const VIEW_MODE = { role: "group", name: "View mode" };

export interface Scope {
  readonly role: string;
  readonly name: string;
}

export function namedScope(data: BrowserSnapshot, scope: Scope): BrowserSnapshot {
  return scopeSnapshot(data, scope.role, scope.name);
}

export function disabledRef(data: BrowserSnapshot, role: string, name: string | RegExp): string {
  const ref = oneRef(data, role, name);
  const refPattern = new RegExp(String.raw`\bref=${ref.slice(1)}\b`);
  const lines = data.snapshot.split("\n").filter((line) => refPattern.test(line));
  assert.equal(lines.length, 1, "Expected one current accessibility node");
  assert.match(lines.at(0) ?? "", /(?:\[|, )disabled(?=[,\]])/);
  return ref;
}

// The header owns the only completion cluster; it has no group of its own, so
// its buttons are found by name. Submit carries the open blocker count.
export const SUBMIT_BUTTON = /^Submit(?: · \d+ to fix)?$/u;

export const RETRY_SAVE = "Retry save";

export async function clickCompletion(name: "Submit" | typeof RETRY_SAVE): Promise<void> {
  const pattern = name === "Submit" ? SUBMIT_BUTTON : name;
  const data = await waitSnapshot(
    (observed) => refsByRole(observed, "button", pattern).length === 1,
    `Expected one ${name} button`,
  );
  const ref = oneRef(data, "button", pattern);
  // Hover keeps the saved-entry notifications expanded over the header.
  await command(["mouse", "move", "1", "1"]);
  await centerControl(ref);
  await command(["click", ref]);
}

export function assertPendingSubmissionActions(data: BrowserSnapshot): void {
  assert.equal(refsByRole(data, "button", "Submit report").length, 0);
  disabledRef(data, "button", SUBMIT_BUTTON);
}

export async function clickIn(
  scope: Scope,
  name: string | RegExp,
  session?: string,
): Promise<void> {
  const ref = await scopedRef(scope, { role: "button", name }, session);
  // Bring the scoped button into view before its pointer click.
  await command(["scrollintoview", ref], session);
  await command(["click", ref], session);
}

export async function fillIn(scope: Scope, name: string | RegExp, value: string): Promise<void> {
  await command(["fill", await scopedRef(scope, { role: "textbox", name }), value]);
}

export async function inputValue(
  scope: Scope,
  name: string | RegExp,
  session?: string,
): Promise<string> {
  const data = await command(
    ["get", "value", await scopedRef(scope, { role: "textbox", name }, session)],
    session,
  );
  assert(typeof data.value === "string", "Invalid textbox value result");
  return data.value;
}

export function scopePredicate(scope: Scope): string {
  const role = JSON.stringify(scope.role);
  const name = JSON.stringify(scope.name);
  return String.raw`(element.getAttribute('role') === ${role} || (${role} === 'form' && element.tagName === 'FORM')) && (element.getAttribute('aria-label') === ${name} || (element.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() || '').join(' ') === ${name})`;
}

/** The item's status control: a button on editable rows named with the full item text. */
export function statusName(text: string): RegExp {
  const label = text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
  return new RegExp(String.raw`^Choose outcome: ${label}\. Status: `);
}

// The accessible name carries a priority suffix, so the page strips it before matching.
function detailsTargetScript(titleName: string): string {
  return String.raw`(() => {
      const titles = [...document.querySelectorAll('.overview-record-trigger')]
        .filter(
          (element) =>
            element.getAttribute('aria-label')?.replace(/, Priority \d+(?=: Edit text, )/u, '') === ${JSON.stringify(titleName)},
        );
      const title = titles[0];
      const preview = title?.closest('[data-overview-item-preview]');
      const actions = preview
        ? [...preview.querySelectorAll('[data-overview-detail-action]')]
        : [];
      return {
        titleCount: titles.length,
        actionCount: actions.length,
        focus: actions[0]?.getAttribute('data-overview-focus'),
        parent: title?.closest('article')?.getAttribute('aria-label'),
      };
    })()`;
}

interface DetailsTarget {
  readonly focus: string;
  readonly parent: string;
}

function assertDetailsTarget(result: unknown, titleName: string): DetailsTarget {
  assert(typeof result === "object" && result !== null);
  const target = result as Record<string, unknown>;
  assert.equal(target.titleCount, 1, `Expected one ${titleName} trigger`);
  assert.equal(target.actionCount, 1, `Expected one details action for ${titleName}`);
  assert(
    typeof target.focus === "string" && target.focus.startsWith("details:"),
    `Expected a stable details focus key for ${titleName}`,
  );
  assert(
    typeof target.parent === "string" && /^(Activity|Product) /u.test(target.parent),
    `Expected an Activity or Product owner for ${titleName}`,
  );
  return { focus: target.focus, parent: target.parent };
}

async function clickDetailsAction(focusKey: string, session?: string): Promise<void> {
  const selector = `[data-overview-focus=${JSON.stringify(focusKey)}]`;
  const keyCount = await command(
    ["eval", `document.querySelectorAll(${JSON.stringify(selector)}).length`],
    session,
  );
  assert.equal(keyCount.result, 1, `Expected one ${selector}`);
  await centerControl(selector, session);
  await command(["click", selector], session);
}

/** Opens the canonical item editor from the separate Edit details action. */
export async function openItemEditor(
  text: string,
  session?: string,
  week: "This week" | "Next week" = "This week",
): Promise<void> {
  const titleName = `${text}: Edit text, ${week}`;
  const context = await command(["eval", detailsTargetScript(titleName)], session);
  const target = assertDetailsTarget(context.result, titleName);
  await clickDetailsAction(target.focus, session);
  await waitScope({ role: "dialog", name: "Item" }, session);
  await findRole("button", "More details", { action: "click", session });
  const parent = target.parent.replace(/^(?:Activity|Product) /u, "");
  await waitScope({ role: "form", name: `${week} update for ${parent}` }, session);
}

async function clickPoint(x: number, y: number): Promise<void> {
  await command(["mouse", "move", String(Math.round(x)), String(Math.round(y))]);
  await command(["mouse", "down", "left"]);
  await command(["mouse", "up", "left"]);
}

export async function clickDisabledButton(data: BrowserSnapshot, name: string): Promise<void> {
  const ref = disabledRef(data, "button", name);
  const box = await command(["get", "box", ref]);
  assert(typeof box.x === "number");
  assert(typeof box.y === "number");
  assert(typeof box.width === "number" && box.width > 0);
  assert(typeof box.height === "number" && box.height > 0);
  await clickPoint(box.x + box.width / 2, box.y + box.height / 2);
}

// Quick entry: focusing the unit's entry line, then typing, opens the form.
export async function startActivityUpdate(text: string): Promise<void> {
  await openEntry(LEAD_FORM_FIXTURE.activityName);
  await command([
    "fill",
    oneRef(await snapshot(), "textbox", entryLabel(LEAD_FORM_FIXTURE.activityName)),
    text,
  ]);
  await waitScope(ADD_FORM);
}

/** Escape in the entry line clears its text (the first press) or closes the form (an empty entry). */
export async function clearEntry(): Promise<void> {
  await command(["focus", await scopedRef(ADD_FORM, { role: "textbox", name: ENTRY_TEXT })]);
  await command(["press", "Escape"]);
  assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), "");
}
