import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import { command, getAttr, snapshot, waitText } from "../../browser.js";
import { assertFocused } from "../../focus.js";
import {
  ARIA_INVALID_ATTRIBUTE,
  clickBackdrop,
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  roleText,
  type Scope,
  scopeCount,
  scopedRef,
  waitClosed,
} from "../../helpers.js";
import {
  ACTIVITY,
  click,
  DESCRIPTION_LABEL,
  fill,
  openSlides,
  persistedOverviewReload,
  persistedReload,
  ref,
  scopedClick,
  type SlideRecord,
  value,
  waitModal,
  waitNoModals,
} from "./form-controls.js";
import { expandSupport, fillIn, openRecordForm, type RecordKind } from "./risk-decision-forms.js";
import { createItem, openSlideRecord } from "./slide-records.js";

const DISCARD_DIALOG_NAME = "Discard changes?";

async function firstInvalidLabel(): Promise<unknown> {
  return (
    await command([
      "eval",
      "Array.from(document.activeElement?.labels ?? []).map(label => label.textContent?.trim()).join(' ')",
    ])
  ).result;
}

async function discardDirtyDialog(
  field: string,
  unsaved: string,
  modalName: string,
): Promise<void> {
  await fill(field, unsaved);
  await click("Cancel");
  await waitModal(DISCARD_DIALOG_NAME, "alertdialog");
  assert.equal(scopeCount(await snapshot(), "alertdialog", DISCARD_DIALOG_NAME), 1);
  await scopedClick({ role: "alertdialog", name: DISCARD_DIALOG_NAME }, "Keep editing");
  assert.equal(await value("textbox", field), unsaved);
  await clickBackdrop(modalName);
  await waitModal(DISCARD_DIALOG_NAME, "alertdialog");
  assert.equal(scopeCount(await snapshot(), "alertdialog", DISCARD_DIALOG_NAME), 1);
  await scopedClick({ role: "alertdialog", name: DISCARD_DIALOG_NAME }, "Keep editing");
  assert.equal(await value("textbox", field), unsaved);
  await command(["press", "Escape"]);
  await waitModal(DISCARD_DIALOG_NAME, "alertdialog");
  await scopedClick({ role: "alertdialog", name: DISCARD_DIALOG_NAME }, "Discard");
  await waitNoModals();
}

// Native required validation blocks an empty submit and keeps the form open.
async function assertEmptySubmitBlocked(form: Scope, kind: RecordKind): Promise<void> {
  await assertFocused(kind);
  await scopedClick(form, `Save ${kind.toLowerCase()}`);
  await assertFocused(kind);
  assert.equal(
    (await command(["eval", "document.activeElement?.validity?.valueMissing === true"])).result,
    true,
  );
  assert.equal(scopeCount(await snapshot(), "form", form.name), 1);
  assert.notEqual(
    await getAttr(
      await scopedRef(form, { role: "textbox", name: "Impact" }),
      ARIA_INVALID_ATTRIBUTE,
    ),
    "true",
  );
  if (kind === "Risk")
    assert.notEqual(
      await getAttr(
        await scopedRef(form, { role: "textbox", name: "Mitigation" }),
        ARIA_INVALID_ATTRIBUTE,
      ),
      "true",
    );
}

// The inline form has no discard prompt: Cancel closes it, drops the typed
// text and returns focus to the unit's "+ Risk" / "+ Decision" button.
async function validateSupportingForm(kind: RecordKind): Promise<void> {
  const startLabel = kind === "Risk" ? "+ Risk" : "+ Decision";
  let form = await openRecordForm(ACTIVITY, kind);
  await assertEmptySubmitBlocked(form, kind);
  await fillIn(form, kind, `E2E unsaved ${kind.toLowerCase()}`);
  await scopedClick(form, "Cancel");
  await waitClosed(form);
  await assertFocused(startLabel);
  form = await openRecordForm(ACTIVITY, kind);
  assert.equal(await value("textbox", kind), "");
  await scopedClick(form, "Cancel");
  await waitClosed(form);
  await assertFocused(startLabel);
}

async function checkItemDialogValidation(): Promise<void> {
  const record: SlideRecord = {
    kind: "Item",
    parent: ACTIVITY,
    text: "E2E discard item",
  };
  await openLeadReport();
  await continueToWriteStep();
  await createItem(ACTIVITY, "Current", { text: record.text });
  await openSlides();
  await openSlideRecord(record);
  await fill(DESCRIPTION_LABEL, "");
  await click("Save item");
  await waitText("Description is required");
  assert.equal(
    await getAttr(await ref("textbox", DESCRIPTION_LABEL), ARIA_INVALID_ATTRIBUTE),
    "true",
  );
  assert.equal(await firstInvalidLabel(), DESCRIPTION_LABEL);
  await discardDirtyDialog(DESCRIPTION_LABEL, "E2E unsaved item", `Edit item — ${ACTIVITY.name}`);
  await assertFocused(`Edit Done: ${record.text}`);
  await openSlideRecord(record);
  assert.equal(await value("textbox", DESCRIPTION_LABEL), record.text);
  await click("Cancel");
  await waitNoModals();
  await persistedReload(record.text);
  assert.equal((await snapshot()).snapshot.includes("E2E unsaved item"), false);
}

async function checkSupportingFormDiscard(kind: RecordKind): Promise<void> {
  const support = kind === "Risk" ? "Risks & Blockers" : "Decisions";
  await openLeadReport();
  await continueToWriteStep();
  await expandSupport(support);
  const baseline = await roleText("region", support);
  await validateSupportingForm(kind);
  await persistedOverviewReload(LEAD_FORM_FIXTURE.currentText);
  await expandSupport(support);
  assert.equal(await roleText("region", support), baseline);
  assert.equal((await snapshot()).snapshot.includes(`E2E unsaved ${kind.toLowerCase()}`), false);
}

export function registerDialogValidationCases(): void {
  void test(
    "canonical record dialogs validate required fields and discard unsaved changes",
    checkItemDialogValidation,
  );
  for (const kind of ["Risk", "Decision"] as const) {
    void test(`${kind.toLowerCase()} form validates required fields and discards unsaved changes`, () =>
      checkSupportingFormDiscard(kind));
  }
}
