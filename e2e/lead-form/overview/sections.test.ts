import assert from "node:assert/strict";
import test from "node:test";

import { prepareE2eData } from "../../setup/lane/reset.js";
import { loginAsHead, openLeadReport } from "../access.js";
import { command, headSession, open, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  roleText,
  saveChanges,
  type Scope,
  scopeCount,
  waitClosed,
  waitScope,
} from "../helpers.js";
import { registerDialogValidationCases } from "../tests/sections/dialog-validation.js";
import {
  click,
  clickRef,
  fill,
  MINIMAL_CURRENT_TEXT,
  openSlides,
  persistedReload,
  PRODUCT,
  PUBLISHED_RECORD_LOCKED,
  scopedClick,
  type SlideRecord,
  value,
  waitModal,
  waitNoModals,
} from "../tests/sections/form-controls.js";
import { registerItemEditingCases } from "../tests/sections/item-editing.js";
import { registerRiskDecisionEditingCases } from "../tests/sections/risk-decision-editing.js";
import { fillIn, openRecordForm } from "../tests/sections/risk-decision-forms.js";
import {
  createItem,
  openSlideRecord,
  saveRequestCount,
  saveSlide,
} from "../tests/sections/slide-records.js";
import { registerSlideSavesCases } from "../tests/sections/slide-saves.js";
import { registerWeeklyFieldsCases } from "../tests/sections/weekly-fields.js";

async function createPublishedLineageDraft(decisionText: string): Promise<void> {
  const nextText = "E2E published next commitment";
  await createItem(PRODUCT, "Next", nextText, "minimal");
  const form = await openRecordForm(PRODUCT, "Decision");
  assert.ok(
    (await roleText("article", `Product ${PRODUCT.name}`)).includes("Planning"),
    "Decision form shows the product's single owned stage",
  );
  await fillIn(form, "Decision", decisionText);
  await fillIn(form, "Impact", "E2E original published impact");
  await scopedClick(form, "Save decision");
  await waitClosed(form);
  await saveChanges();
  await clickRef(oneRef(await snapshot(), "button", "Continue to Step 3: Preview & submit"));
  await waitScope({ role: "region", name: "Report preview before submission" });
  await clickRef(oneRef(await snapshot(), "button", "Confirm and submit"));
  await waitModal("Confirm submission", "alertdialog");
  await scopedClick({ role: "alertdialog", name: "Confirm submission" }, "Submit");
  await waitText("Report submitted");
  await waitNoModals();
}

async function publishAndReopenPeriod(): Promise<void> {
  const session = headSession();
  await loginAsHead(session);
  await open(`/head/report/${LEAD_FORM_FIXTURE.reportId}`, session);
  await waitText("Publish & lock", session);
  await click("Publish & lock", session);
  const publishDialog: Scope = {
    role: "alertdialog",
    name: "Publish & lock report?",
  };
  await waitModal("Publish & lock report?", "alertdialog", session);
  assert.ok(
    (await roleText("alertdialog", "Publish & lock report?", session)).includes(
      "1 of 2 reporters haven't submitted yet.",
    ),
  );
  await scopedClick(publishDialog, "Publish anyway", session);
  await waitText("Period published & locked", session);
  await waitNoModals(session);
  await waitText("Reopen period", session);
  await click("Reopen period", session);
  await waitModal("Reopen this period?", "alertdialog", session);
  await scopedClick({ role: "alertdialog", name: "Reopen this period?" }, "Reopen", session);
  await waitText("Period reopened", session);
  await waitNoModals(session);
  await openLeadReport();
  await continueToWriteStep();
  await waitText(MINIMAL_CURRENT_TEXT);
  assert.equal(scopeCount(await snapshot(), "textbox", entryLabel(PRODUCT.name, "current")), 1);
}

// Overview lists own decisions as read-only rows (Decisions region is a
// summary), so the published decision is edited and delete-probed in Slides.
async function editPublishedDecision(decisionText: string): Promise<void> {
  const record: SlideRecord = {
    kind: "Decision",
    parent: PRODUCT,
    text: decisionText,
  };
  await openSlides();
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Decision *"), decisionText);
  const impact = "E2E revised published impact";
  await fill("Impact *", impact);
  await saveSlide("Save decision");
  await persistedReload(decisionText);
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Impact *"), impact);
  await click("Delete");
  await waitModal("Delete decision?", "alertdialog");
  await scopedClick({ role: "alertdialog", name: "Delete decision?" }, "Delete");
  await waitText(PUBLISHED_RECORD_LOCKED);
  await scopedClick({ role: "alertdialog", name: "Delete decision?" }, "Cancel");
  await waitNoModals();
}

async function rejectPublishedItemDeletion(): Promise<void> {
  const record: SlideRecord = {
    kind: "Item",
    parent: PRODUCT,
    text: MINIMAL_CURRENT_TEXT,
  };
  await openSlides();
  await openSlideRecord(record);
  const before = await saveRequestCount();
  await click("Delete");
  await waitModal("Delete item?", "alertdialog");
  await scopedClick({ role: "alertdialog", name: "Delete item?" }, "Delete");
  await waitText(PUBLISHED_RECORD_LOCKED);
  await command([
    "wait",
    "--fn",
    "Array.from(document.getElementsByTagName('div')).some(element => element.getAttribute('role') === 'alertdialog' && element.getAttribute('aria-busy') !== 'true')",
  ]);
  assert.equal(scopeCount(await snapshot(), "alertdialog", "Delete item?"), 1);
  await scopedClick({ role: "alertdialog", name: "Delete item?" }, "Cancel");
  await waitNoModals();
  await persistedReload(record.text);
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Description *"), record.text);
  assert.equal(await saveRequestCount(), before + 1);
  await click("Cancel");
  await waitNoModals();
}

registerE2eHooks();
registerItemEditingCases();
registerDialogValidationCases();
registerRiskDecisionEditingCases();
void test("reopened published records retain edit and forbid destructive deletion", async (context) => {
  await prepareE2eData("minimal", context.signal);
  await openLeadReport();
  await continueToWriteStep();
  await waitText(MINIMAL_CURRENT_TEXT);
  const decisionText = "E2E published decision";
  await createPublishedLineageDraft(decisionText);
  await publishAndReopenPeriod();
  await editPublishedDecision(decisionText);
  await rejectPublishedItemDeletion();
});
registerSlideSavesCases();
registerWeeklyFieldsCases();
