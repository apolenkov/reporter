import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import { command, getAttr, snapshot, waitText } from "../../browser.js";
import { assertFocused } from "../../focus.js";
import {
  clickBackdrop,
  LEAD_FORM_FIXTURE,
  roleText,
  scopeCount,
  scopedRef,
  waitClosed,
} from "../../helpers.js";
import {
  ACTIVITY,
  click,
  fill,
  openSlides,
  persistedReload,
  ref,
  scopedClick,
  type SlideRecord,
  value,
  waitModal,
  waitNoModals,
} from "./form-controls.js";
import {
  expandSupport,
  fillIn,
  openRecordForm,
  type RecordKind,
} from "./risk-decision-forms.js";
import { createItem, openSlideRecord } from "./slide-records.js";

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
  await waitModal("Discard changes?", "alertdialog");
  assert.equal(
    scopeCount(await snapshot(), "alertdialog", "Discard changes?"),
    1,
  );
  await scopedClick(
    { role: "alertdialog", name: "Discard changes?" },
    "Keep editing",
  );
  assert.equal(await value("textbox", field), unsaved);
  await clickBackdrop(modalName);
  await waitModal("Discard changes?", "alertdialog");
  assert.equal(
    scopeCount(await snapshot(), "alertdialog", "Discard changes?"),
    1,
  );
  await scopedClick(
    { role: "alertdialog", name: "Discard changes?" },
    "Keep editing",
  );
  assert.equal(await value("textbox", field), unsaved);
  await command(["press", "Escape"]);
  await waitModal("Discard changes?", "alertdialog");
  await scopedClick(
    { role: "alertdialog", name: "Discard changes?" },
    "Discard",
  );
  await waitNoModals();
}

// The inline form has no discard prompt: Cancel closes it, drops the typed
// text and returns focus to the unit's "+ Risk or decision" button.
async function validateSupportingForm(kind: RecordKind): Promise<void> {
  const saveLabel = `Save ${kind.toLowerCase()}`;
  let form = await openRecordForm(ACTIVITY, kind);
  await assertFocused(kind);
  // Native required validation blocks an empty submit and keeps the form open.
  await scopedClick(form, saveLabel);
  await assertFocused(kind);
  assert.equal(
    (
      await command([
        "eval",
        "document.activeElement?.validity?.valueMissing === true",
      ])
    ).result,
    true,
  );
  assert.equal(scopeCount(await snapshot(), "form", form.name), 1);
  await scopedClick(
    form,
    kind === "Risk"
      ? "+ Add impact and mitigation"
      : "+ Add impact and deadline",
  );
  assert.notEqual(
    await getAttr(await scopedRef(form, "textbox", "Impact"), "aria-invalid"),
    "true",
  );
  if (kind === "Risk")
    assert.notEqual(
      await getAttr(
        await scopedRef(form, "textbox", "Mitigation"),
        "aria-invalid",
      ),
      "true",
    );
  await fillIn(form, kind, `E2E unsaved ${kind.toLowerCase()}`);
  await scopedClick(form, "Cancel");
  await waitClosed(form);
  await assertFocused("+ Risk or decision");
  form = await openRecordForm(ACTIVITY, kind);
  assert.equal(await value("textbox", kind), "");
  await scopedClick(form, "Cancel");
  await waitClosed(form);
  await assertFocused("+ Risk or decision");
}

export function registerDialogValidationCases(): void {
  void test("canonical record dialogs validate required fields and discard unsaved changes", async () => {
    const record: SlideRecord = {
      kind: "Item",
      parent: ACTIVITY,
      text: "E2E discard item",
    };
    await openLeadReport();
    await createItem(ACTIVITY, "Current", record.text);
    await openSlides();
    await openSlideRecord(record);
    await fill("Description *", "");
    await click("Save item");
    await waitText("Description is required");
    assert.equal(
      await getAttr(await ref("textbox", "Description *"), "aria-invalid"),
      "true",
    );
    assert.equal(await firstInvalidLabel(), "Description *");
    await discardDirtyDialog(
      "Description *",
      "E2E unsaved item",
      `Edit item — ${ACTIVITY.name}`,
    );
    await assertFocused(`Edit Completed: ${record.text}`);
    await openSlideRecord(record);
    assert.equal(await value("textbox", "Description *"), record.text);
    await click("Cancel");
    await waitNoModals();
    await persistedReload(record.text);
    assert.equal(
      (await snapshot()).snapshot.includes("E2E unsaved item"),
      false,
    );
  });
  for (const kind of ["Risk", "Decision"] as const) {
    void test(`${kind.toLowerCase()} form validates required fields and discards unsaved changes`, async () => {
      const support = kind === "Risk" ? "Risks & Blockers" : "Decisions";
      await openLeadReport();
      await expandSupport(support);
      const baseline = await roleText("region", support);
      await validateSupportingForm(kind);
      await persistedReload(LEAD_FORM_FIXTURE.currentText);
      await expandSupport(support);
      assert.equal(await roleText("region", support), baseline);
      assert.equal(
        (await snapshot()).snapshot.includes(
          `E2E unsaved ${kind.toLowerCase()}`,
        ),
        false,
      );
    });
  }
}
