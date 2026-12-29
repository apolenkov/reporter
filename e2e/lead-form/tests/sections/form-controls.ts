import assert from "node:assert/strict";

import { ACTIVITY_ID } from "../../../setup/lane/overlay-items.js";
import { openLeadReport } from "../../access.js";
import {
  command,
  fill as fillField,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  modalScopeScript,
  roleText,
  type Scope,
  scopeCount,
  scopedRef,
  SERVER_UNREACHABLE,
  waitScope,
} from "../../helpers.js";
import { WEEK_HEADING } from "../../week-page.js";
import { goToSlideWith, waitSlides } from "../slide-deck.js";

export type Week = "Current" | "Next";

export type ParentCase = {
  readonly kind: "product";
  readonly name: string;
} & ({ readonly unstaged: true; readonly id: string } | { readonly unstaged?: false });

export interface SlideRecord {
  readonly kind: "Item" | "Risk" | "Decision";
  readonly parent: ParentCase;
  readonly text: string;
}

export const PRODUCT: ParentCase = {
  kind: "product",
  name: LEAD_FORM_FIXTURE.productName,
};

export const ACTIVITY: ParentCase = {
  kind: "product",
  unstaged: true,
  id: ACTIVITY_ID,
  name: LEAD_FORM_FIXTURE.activityName,
};

// Keep the original scenario names and record text independent of the catalogue kind.
export const PARENTS = [
  { ...PRODUCT, label: "product" },
  { ...ACTIVITY, label: "activity" },
] as const;

export type ParentScenario = (typeof PARENTS)[number];

export const PRIORITY_LABEL = "Priority";

export const DESCRIPTION_LABEL = "Description *";

export const WEEKLY_FORM: Scope = {
  role: "form",
  name: `Weekly fields for ${LEAD_FORM_FIXTURE.activityName}`,
};

export const DECISION_DIALOG: Scope = {
  role: "dialog",
  name: /^(Add|Edit) decision$/,
};

export const ITEM_DIALOG: Scope = { role: "dialog", name: /^Edit item — / };

export const RISK_DIALOG: Scope = {
  role: "dialog",
  name: /^(Add|Edit) risk — /,
};

export const DEADLINE_SEGMENTS = [
  { maximum: "12", digits: "01" },
  { maximum: "31", digits: "01" },
  { maximum: "275760", digits: "2000" },
] as const;

export const SAVE_ROUTE = "**/trpc/*reports.saveDraft*";

export const FETCH_FAILURE = `Slide save failed. ${SERVER_UNREACHABLE}`;

export const MINIMAL_CURRENT_TEXT = "Minimal editable report item";

export const PUBLISHED_RECORD_LOCKED = "Published report records cannot be deleted or replaced.";

const NO_MODALS =
  "!Array.from(document.getElementsByTagName('div')).some(element => ['dialog', 'alertdialog'].includes(element.getAttribute('role')) && element.getAttribute('aria-modal') === 'true')";

export async function ref(role: string, name: string): Promise<string> {
  const matches = refsByRole(await snapshot(), role, name);
  assert.equal(matches.length, 1, `Expected one ${role}: ${name}`);
  const match = matches.at(0);
  assert.ok(match);
  return match;
}

// Bring the button into view and let the browser check the pointer target.
export async function clickRef(target: string, session?: string): Promise<void> {
  await command(["scrollintoview", target], session);
  await command(["click", target], session);
}

export async function click(name: string, session?: string): Promise<void> {
  const matches = refsByRole(await snapshot(session), "button", name);
  assert.equal(matches.length, 1, `Expected one button: ${name}`);
  const target = matches.at(0);
  assert.ok(target);
  await clickRef(target, session);
}

export async function scopedClick(
  scope: Scope,
  name: string | RegExp,
  session?: string,
): Promise<void> {
  await clickRef(await scopedRef(scope, "button", { name, session }), session);
}

export async function select(name: string, value: string): Promise<void> {
  await command(["select", await ref("combobox", name), value]);
}

export async function value(role: string, name: string): Promise<unknown> {
  return (await command(["get", "value", await ref(role, name)])).value;
}

export async function fill(label: string, text: string): Promise<void> {
  if (text !== "") {
    await fillField(label, text);
    return;
  }
  await clearTextbox(await ref("textbox", label));
}

export async function clearTextbox(target: string): Promise<void> {
  const original = (await command(["get", "value", target])).value;
  assert.ok(typeof original === "string");
  assert.doesNotMatch(original, /[\r\n]/, "Keyboard clear expects a single line");
  await command(["click", target]);
  await command(["press", "End"]);
  await command(["press", "Shift+Home"]);
  const selection = (
    await command([
      "eval",
      "({start: document.activeElement?.selectionStart, end: document.activeElement?.selectionEnd, value: document.activeElement?.value})",
    ])
  ).result;
  assert.deepEqual(selection, {
    start: 0,
    end: original.length,
    value: original,
  });
  await command(["press", "Backspace"]);
  assert.equal((await command(["get", "value", target])).value, "");
}

export async function checked(name: string): Promise<boolean> {
  return (await command(["is", "checked", await ref("checkbox", name)])).checked as boolean;
}

export async function setPriority(on: boolean): Promise<void> {
  await command([on ? "check" : "uncheck", await ref("checkbox", PRIORITY_LABEL)]);
  assert.equal(await checked(PRIORITY_LABEL), on);
}

export async function waitModal(
  name?: string,
  role: "dialog" | "alertdialog" = "dialog",
  session?: string,
): Promise<void> {
  const scope: Scope = { role, name: name ?? /.*/u };
  await command(["wait", "--fn", modalScopeScript(scope)], session);
  await waitScope(scope, session);
}

export async function assertModal(name: string): Promise<void> {
  await waitModal(name);
  await waitText(name);
  assert.equal(scopeCount(await snapshot(), "dialog", name), 1);
  assert.ok((await roleText("dialog", name)).includes(name));
}

export async function waitNoModals(session?: string): Promise<void> {
  await command(["wait", "--fn", NO_MODALS], session).catch(async (error: unknown) => {
    if (error instanceof Error && error.name !== "AbortError") {
      Object.assign(error, { message: `${error.message}\n${(await snapshot(session)).snapshot}` });
    }
    throw error;
  });
  const data = await snapshot(session);
  assert.equal(scopeCount(data, "dialog"), 0);
  assert.equal(scopeCount(data, "alertdialog"), 0);
}

export async function openSlides(): Promise<void> {
  await openLeadReport("slides");
  await waitSlides();
}

export async function waitForOverviewParent(parent: ParentCase): Promise<void> {
  await waitScope(unitScope(parent));
}

export async function persistedOverviewReload(text: string, parent?: ParentCase): Promise<void> {
  await reload();
  await continueToWriteStep();
  if (parent) await waitForOverviewParent(parent);
  await waitText(text);
  assert.ok((await snapshot()).snapshot.includes(text));
}

export async function persistedReload(text: string, parent?: ParentCase): Promise<void> {
  await reload();
  await waitScope(WEEK_HEADING);
  if (parent) await waitForOverviewParent(parent);
  await goToSlideWith(text);
}

export async function selectProductStages(): Promise<void> {
  await command(["check", await ref("checkbox", "Development")]);
  await command(["check", await ref("checkbox", "Testing")]);
  assert.equal(await checked("Development"), true);
  assert.equal(await checked("Testing"), true);
}

export function unitScope(parent: ParentCase): { role: "article"; name: string } {
  return { role: "article", name: `Product ${parent.name}` };
}
