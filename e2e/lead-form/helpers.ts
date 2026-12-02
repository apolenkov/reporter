import assert from "node:assert/strict";

import {
  ARCHIVED_FILL_FIXTURE,
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
} from "../setup/fixture-data.js";
import { command, findRole, getAttr, refsByRole, snapshot } from "./browser.js";
import type { BrowserSnapshot } from "./snapshot-scope.js";
import { scopeCount, scopeSnapshot, scopeSnapshots } from "./snapshot-scope.js";

export { ARCHIVED_FILL_FIXTURE, LEAD_FORM_FIXTURE, OPEN_WORK_FIXTURE };
export { scopeCount, scopeSnapshot, scopeSnapshots } from "./snapshot-scope.js";

export interface Scope {
  readonly role: string;
  readonly name: string | RegExp;
}

const VISIBILITY_TIMEOUT_MS = 25_000;
// Bounds one idle wait so a condition that flips without any DOM mutation
// (layout, scroll) is still re-observed.
const DOM_CHANGE_WAIT_MS = 2000;

// Page-side change counter. Arming records the count the next snapshot is
// based on; a navigation drops both globals, which also counts as a change.
const ARM_DOM_CHANGE_SIGNAL = `(() => {
  const w = window;
  w.__e2eMutations ??= (() => {
    const state = { count: 0 };
    new MutationObserver(() => { state.count += 1; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    return state;
  })();
  w.__e2eSeen = w.__e2eMutations.count;
  return true;
})()`;
const DOM_CHANGED = "(window.__e2eMutations?.count ?? -1) !== window.__e2eSeen";

/**
 * Re-evaluates `condition` on a fresh snapshot only after the DOM changed
 * since the previous one; the CLI waits for the change instead of repeatedly
 * building the full accessibility tree. Arming precedes each snapshot, so a
 * mutation between them is never missed.
 */
export async function waitSnapshot(
  condition: (data: BrowserSnapshot) => boolean | Promise<boolean>,
  description: string,
  session?: string,
): Promise<BrowserSnapshot> {
  const deadline = performance.now() + VISIBILITY_TIMEOUT_MS;
  for (;;) {
    await command(["eval", ARM_DOM_CHANGE_SIGNAL], session);
    const observed = await snapshot(session);
    if (await condition(observed)) return observed;
    const remaining = deadline - performance.now();
    assert(remaining > 0, `${description}\n${observed.snapshot}`);
    // A timed-out or interrupted wait only triggers the next observation;
    // a dead session fails there.
    await command(
      [
        "wait",
        "--fn",
        DOM_CHANGED,
        "--timeout",
        String(Math.ceil(Math.min(remaining, DOM_CHANGE_WAIT_MS))),
      ],
      session,
    ).catch((error: unknown) => {
      if (error instanceof Error && error.name === "AbortError") throw error;
    });
  }
}

export async function waitNotification(
  text: string,
  session?: string,
): Promise<void> {
  await waitSnapshot(
    (data) =>
      scopeSnapshots(data, "region", "Notifications alt+T").some(
        (region) => scopeCount(region, "StaticText", text) > 0,
      ),
    `Expected notification: ${text}`,
    session,
  );
}

export function oneRef(
  data: BrowserSnapshot,
  role: string,
  name: string | RegExp,
): string {
  const refs = refsByRole(data, role, name);
  assert.equal(refs.length, 1, `Expected one ${role}: ${String(name)}`);
  const ref = refs.at(0);
  assert(ref, "Missing accessibility reference");
  return ref;
}

export async function scopedRef(
  scope: Scope,
  role: string,
  name: string | RegExp,
  session?: string,
): Promise<string> {
  return oneRef(
    scopeSnapshot(await waitScope(scope, session), scope.role, scope.name),
    role,
    name,
  );
}

/** Page-side expression: true when some `div` matches the scope and is a visible `aria-modal` dialog. */
export function modalScopeScript(scope: Scope): string {
  return `Array.from(document.getElementsByTagName('div')).some(element => ${scopePredicate(scope)} && element.getAttribute('aria-modal') === 'true' && element.getClientRects().length > 0)`;
}

function scopePredicate(scope: Scope): string {
  const name =
    scope.name instanceof RegExp
      ? `new RegExp(${JSON.stringify(scope.name.source)}, ${JSON.stringify(scope.name.flags)}).test(name)`
      : `name === ${JSON.stringify(scope.name)}`;
  const role = JSON.stringify(scope.role);
  return String.raw`(() => {
    const roleMatches = element.getAttribute('role') === ${role}
      || (${role} === 'form' && element.tagName === 'FORM')
      || (${role} === 'region' && element.tagName === 'SECTION');
    const name = element.getAttribute('aria-label')
      ?? (element.getAttribute('aria-labelledby') ?? '').split(/\s+/)
        .map(id => document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '').join(' ');
    return roleMatches && (${name});
  })()`;
}

export async function waitScope(
  scope: Scope,
  session?: string,
): Promise<BrowserSnapshot> {
  const observed = await waitSnapshot(
    (data) => scopeCount(data, scope.role, scope.name) === 1,
    `Expected ${scope.role}: ${String(scope.name)}`,
    session,
  );
  if (scope.role === "dialog" || scope.role === "alertdialog") {
    await command(
      [
        "wait",
        "--fn",
        `(() => {
          const dialogs = Array.from(document.getElementsByTagName('div')).filter(element => ${scopePredicate(scope)});
          if (dialogs.length !== 1) return false;
          const dialog = dialogs[0];
          if (dialog.getAnimations().some(animation => animation.playState === 'running')) return false;
          const rect = dialog.getBoundingClientRect();
          const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return rect.width > 0 && rect.height > 0 && target !== null && dialog.contains(target);
        })()`,
      ],
      session,
    );
    return snapshot(session);
  }
  return observed;
}

export async function waitClosed(
  scope: Scope,
  session?: string,
): Promise<void> {
  await waitSnapshot(
    (data) => scopeCount(data, scope.role, scope.name) === 0,
    `Expected closed ${scope.role}: ${String(scope.name)}`,
    session,
  );
  if (scope.role === "dialog" || scope.role === "alertdialog") {
    await command(
      [
        "wait",
        "--fn",
        `Array.from(document.getElementsByTagName('div')).every(element => !${scopePredicate(scope)})`,
      ],
      session,
    );
  }
}

export async function waitButton(
  name: string,
  options: {
    readonly present?: boolean;
    readonly busy?: boolean;
    readonly session?: string;
  } = {},
): Promise<void> {
  await waitSnapshot(
    async (data) => {
      const refs = refsByRole(data, "button", name);
      if (options.present === false) return refs.length === 0;
      if (options.busy === undefined) return refs.length > 0;
      for (const ref of refs) {
        if (
          (await getAttr(ref, "aria-busy", options.session)) ===
          String(options.busy)
        )
          return true;
      }
      return false;
    },
    `Expected button ${name}, present=${options.present ?? true}, busy=${String(options.busy)}`,
    options.session,
  );
}

export async function clickBackdrop(
  name: string,
  session?: string,
): Promise<void> {
  const data = await command(
    [
      "eval",
      `(() => { const dialogs = Array.from(document.getElementsByTagName('div')).filter(element => ${scopePredicate({ role: "dialog", name })}); if (dialogs.length !== 1) throw new Error('Expected one named dialog'); const rect = dialogs[0].getBoundingClientRect(); return { x: rect.x, y: rect.y, height: rect.height }; })()`,
    ],
    session,
  );
  const box = data.result;
  assert(typeof box === "object" && box !== null);
  assert("x" in box && typeof box.x === "number" && box.x > 1);
  assert("y" in box && typeof box.y === "number");
  assert("height" in box && typeof box.height === "number" && box.height > 0);
  await command(
    [
      "mouse",
      "move",
      String(Math.floor(box.x - 1)),
      String(Math.round(box.y + box.height / 2)),
    ],
    session,
  );
  await command(["mouse", "down", "left"], session);
  await command(["mouse", "up", "left"], session);
}

export async function roleText(
  role: string,
  name: string,
  session?: string,
): Promise<string> {
  const data = await findRole(role, name, "text", { session });
  assert(typeof data.text === "string", "Invalid browser role text result");
  return data.text;
}

export async function setOffline(
  offline: boolean,
  session?: string,
): Promise<void> {
  await command(["set", "offline", offline ? "on" : "off"], session);
  await command(["wait", "--fn", `navigator.onLine === ${!offline}`], session);
}

const AUTOSAVE_STATUS_TEXTS = `Array.from(document.querySelectorAll('[role="status"]'))
  .map(element => element.textContent?.trim() ?? '')`;
const SAVED_STATUS = `/^(?:All changes saved|Draft saved|Autosaved|Saved .+)$/u`;
const UNSETTLED_STATUS = `/^(?:Draft changes pending|Saving draft|Draft save failed|Pending…|Saving…|Save failed|Some changes are not saved|\\d+ unsaved changes?|Unsaved update.*|Saving plan outcome…|You’re offline — changes will save when the connection returns)$/u`;

export async function waitAutosaveStatus(
  text: string,
  session?: string,
): Promise<void> {
  await waitSnapshot(
    (data) =>
      scopeSnapshots(data, "status").some(
        (status) => scopeCount(status, "StaticText", text) > 0,
      ),
    `Expected autosave status: ${text}`,
    session,
  );
}

/** The live status follows the acknowledged baseline, not an optimistic row. */
export async function waitDraftSaved(session?: string): Promise<void> {
  await command(
    [
      "wait",
      "--fn",
      `(() => { const statuses = ${AUTOSAVE_STATUS_TEXTS}; const busySave = document.querySelector('button[aria-label="Saving draft"][aria-busy="true"]'); return statuses.some(text => ${SAVED_STATUS}.test(text)) && !statuses.some(text => ${UNSETTLED_STATUS}.test(text)) && busySave === null; })()`,
      "--timeout",
      String(VISIBILITY_TIMEOUT_MS),
    ],
    session,
  );
}

// Local draft edits become pending on the next render. If the canonical editor
// already acknowledged the edit (or it was a no-op), allow a bounded render
// window before accepting its saved status. Pending edits use the real autosave
// debounce; only an observed error exposes an action to click.
const DIRTY_WAIT_MS = 3000;

export async function saveChanges(session?: string): Promise<void> {
  await saveDraft(session);
}

export async function saveDraft(session?: string): Promise<void> {
  await command(["eval", "window.__saveWaitFrom = performance.now()"], session);
  await command(
    [
      "wait",
      "--fn",
      `(() => { const statuses = ${AUTOSAVE_STATUS_TEXTS}; return statuses.some(text => ${UNSETTLED_STATUS}.test(text)) || performance.now() - window.__saveWaitFrom > ${DIRTY_WAIT_MS}; })()`,
      "--timeout",
      String(VISIBILITY_TIMEOUT_MS),
    ],
    session,
  );
  const data = await snapshot(session);
  const retryName = /^Retry (?:save|saving draft)$/u;
  const retries = refsByRole(data, "button", retryName);
  if (retries.length > 0) {
    const ref = oneRef(data, "button", retryName);
    assert.equal(await getAttr(ref, "disabled", session), null);
    assert.equal(await getAttr(ref, "aria-busy", session), "false");
    await command(["click", ref], session);
  }
  await waitDraftSaved(session);
}

/** Accessible name of the in-grid entry line of a Product or Activity unit. */
export function entryLabel(
  unitName: string,
  week: "current" | "next" = "current",
): string {
  return week === "current"
    ? `Add what happened — ${unitName}, This week`
    : `Plan something — ${unitName}, Next week`;
}

/** Opens the entry form by focusing the unit's entry line (quick entry). */
export async function openEntry(
  unitName: string,
  week: "current" | "next" = "current",
  session?: string,
): Promise<void> {
  await findRole("textbox", entryLabel(unitName, week), "click", { session });
}
