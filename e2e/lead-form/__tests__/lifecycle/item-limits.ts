import assert from "node:assert/strict";
import test from "node:test";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";

import { openLeadReport } from "../../access.js";
import { command, findRole, getAttr, reload, snapshot } from "../../browser.js";
import {
  LEAD_FORM_FIXTURE,
  oneRef,
  saveDraft,
  scopedRef,
  waitButton,
  waitClosed,
  waitSnapshot,
} from "../../helpers.js";
import {
  assertPersistedItem,
  saveActivityUpdate,
} from "./draft-persistence.js";
import {
  ACTIVITY_FORM,
  ADD_FORM,
  clickIn,
  ENTRY_TEXT,
  fillIn,
  inputValue,
  namedScope,
  openItemEditor,
  type Scope,
  startActivityUpdate,
  statusName,
} from "./entry-controls.js";

/** The short add form checks length when the Lead saves, not while typing. */
async function checkAddFormLimit(prefix: string): Promise<string> {
  const boundary = prefix.padEnd(SAFE_TEXT_MAX_LENGTH, "x");
  await fillIn(ADD_FORM, ENTRY_TEXT, `${boundary}x`);
  await clickIn(ADD_FORM, "Save");
  // The entry line reports the limit in an alert; its textbox has no invalid state.
  await waitSnapshot(
    (data) =>
      namedScope(data, ADD_FORM).snapshot.includes(
        `Description must be ${SAFE_TEXT_MAX_LENGTH} characters or fewer.`,
      ),
    "Expected the add form to report the description limit",
  );
  assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), `${boundary}x`);
  await fillIn(ADD_FORM, ENTRY_TEXT, boundary);
  return boundary;
}

export async function checkRecordLimit(
  scope: Scope,
  label: string,
  prefix: string,
  saveLabel: string,
  validation: "live" | "on-save" = "live",
): Promise<string> {
  const boundary = prefix.padEnd(SAFE_TEXT_MAX_LENGTH, "x");
  await fillIn(scope, label, `${boundary}x`);
  if (validation === "live") {
    assert.equal(
      await getAttr(await scopedRef(scope, "textbox", label), "aria-invalid"),
      "true",
    );
    assert.match(
      namedScope(await snapshot(), scope).snapshot,
      /501 \/ 500 characters.*1 over the limit/,
    );
  }
  await clickIn(scope, saveLabel);
  if (validation === "on-save") {
    // The quick form checks the limit on Save and keeps the oversized input.
    await waitSnapshot(
      (data) =>
        /must be 500 characters or fewer\./.test(
          namedScope(data, scope).snapshot,
        ),
      "Expected the quick form to report the length limit",
    );
  }
  assert.equal(await inputValue(scope, label), `${boundary}x`);
  assert.equal(
    await getAttr(await scopedRef(scope, "textbox", label), "aria-invalid"),
    "true",
  );
  await fillIn(scope, label, boundary);
  // The quick form revalidates on the next Save; the final Save proves it.
  if (validation === "live") {
    assert.equal(
      await getAttr(await scopedRef(scope, "textbox", label), "aria-invalid"),
      "false",
    );
  }
  return boundary;
}

export function registerItemLimitsCases(): void {
  void test("item description and pause reason limits accept corrected boundary values", async () => {
    await openLeadReport();
    await startActivityUpdate("E2E item description limit");
    const description = await checkAddFormLimit("E2E boundary item ");
    await saveActivityUpdate(description);
    await assertPersistedItem(description);
    // The pause reason belongs to the item's details, edited canonically.
    await openItemEditor(description);
    await command([
      "click",
      oneRef(namedScope(await snapshot(), ACTIVITY_FORM), "button", "Paused"),
    ]);
    const reason = await checkRecordLimit(
      ACTIVITY_FORM,
      "Pause reason *",
      "E2E boundary pause ",
      "Save",
    );
    await clickIn(ACTIVITY_FORM, "Save");
    await waitClosed(ACTIVITY_FORM);
    await openItemEditor(description);
    assert.equal(await inputValue(ACTIVITY_FORM, "Description *"), description);
    assert.equal(await inputValue(ACTIVITY_FORM, "Pause reason *"), reason);
    await clickIn(ACTIVITY_FORM, "Cancel");
    await waitClosed(ACTIVITY_FORM);
  });
  void test("next step limit accepts a corrected boundary value", async () => {
    const text = "E2E next step limit item";
    await openLeadReport();
    await startActivityUpdate(text);
    await saveActivityUpdate(text);
    // A new entry starts Done, which cannot carry a next step: resume it first.
    await command([
      "click",
      oneRef(await snapshot(), "button", statusName(text)),
    ]);
    await findRole("menuitem", "In progress", "click");
    await saveDraft();
    await openLeadReport("slides");
    await findRole("button", "Document", "click");
    await findRole(
      "button",
      `Expand full details for In progress: ${text}`,
      "click",
    );
    await findRole("button", `Edit In progress: ${text}`, "click");
    const dialog = {
      role: "dialog",
      name: `Edit item — ${LEAD_FORM_FIXTURE.activityName}`,
    };
    const next = await checkRecordLimit(
      dialog,
      "Next step (optional)",
      "E2E boundary next step ",
      "Save item",
    );
    await clickIn(dialog, "Save item");
    await waitClosed(dialog);
    await reload();
    await waitButton(`Expand full details for In progress: ${text}`);
    await findRole(
      "button",
      `Expand full details for In progress: ${text}`,
      "click",
    );
    await findRole("button", `Edit In progress: ${text}`, "click");
    assert.equal(await inputValue(dialog, "Next step (optional)"), next);
    await clickIn(dialog, "Cancel");
    await waitClosed(dialog);
  });
}
