import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import { command, getAttr, refsByRole, snapshot, waitText } from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopeSnapshot,
} from "../../helpers.js";
import {
  ACTIVITY,
  assertModal,
  checked,
  click,
  DESCRIPTION_LABEL,
  fill,
  ITEM_DIALOG,
  openSlides,
  PARENTS,
  type ParentScenario,
  persistedOverviewReload,
  persistedReload,
  PRIORITY_LABEL,
  PRODUCT,
  ref,
  select,
  selectProductStages,
  setPriority,
  type SlideRecord,
  value,
  waitNoModals,
  type Week,
} from "./form-controls.js";
import { createItem, deleteSlideRecord, openSlideRecord, saveSlide } from "./slide-records.js";

const NEXT_STEP_LABEL = "Next step (optional)";
const RETAINED_NEXT_STEP = "E2E retained next step";

// A quick-entry "what happened" line is saved as Completed; a completed item
// cannot carry a next step, so tests that edit one resume it first.
async function resumeItem(): Promise<void> {
  await click("In progress");
  assert.equal(await getAttr(await ref("button", "In progress"), "aria-pressed"), "true");
}

async function assertItemExtras(nextStep: string, priority: boolean): Promise<void> {
  assert.equal(await value("textbox", NEXT_STEP_LABEL), nextStep);
  assert.equal(await checked(PRIORITY_LABEL), priority);
}

async function assertNoForeignStages(): Promise<void> {
  const data = scopeSnapshot(await snapshot(), ITEM_DIALOG.role, ITEM_DIALOG.name);
  for (const name of ["Planning", "Analysis", "Design"])
    assert.equal(refsByRole(data, "checkbox", name).length, 0);
}

async function assertNoItemStages(): Promise<void> {
  const data = scopeSnapshot(await snapshot(), ITEM_DIALOG.role, ITEM_DIALOG.name);
  assert.equal(scopeCount(data, "group", "Stage"), 0);
}

async function assertSingleStageProduct(): Promise<void> {
  const data = scopeSnapshot(await snapshot(), ITEM_DIALOG.role, ITEM_DIALOG.name);
  const stage = scopeSnapshot(data, "group", "Stage");
  assert.ok(stage.snapshot.includes(LEAD_FORM_FIXTURE.singleStageName));
  assert.equal(scopeCount(stage, "checkbox"), 0);
  assert.equal(scopeCount(stage, "button"), 0);
  const priority = refsByRole(data, "checkbox", PRIORITY_LABEL);
  assert.equal(priority.length, 1);
  assert.deepEqual(refsByRole(data, "checkbox", /.*/), priority);
}

async function stageInvalid(): Promise<unknown> {
  return (
    await command([
      "eval",
      "Array.from(document.getElementsByTagName('fieldset')).find(fieldset => fieldset.firstElementChild?.tagName === 'LEGEND' && fieldset.firstElementChild.textContent?.trim() === 'Stage')?.getAttribute('aria-invalid')",
    ])
  ).result;
}

async function switchToMultiStageProduct(text: string): Promise<void> {
  await select("Product", PRODUCT.name);
  await assertModal(`Edit item — ${PRODUCT.name}`);
  await assertItemExtras(RETAINED_NEXT_STEP, true);
  assert.equal(await value("textbox", DESCRIPTION_LABEL), text);
  assert.equal(await checked("Development"), false);
  assert.equal(await checked("Testing"), false);
  await assertNoForeignStages();
  await click("Save item");
  await waitText("Select at least one stage.");
  assert.equal(await stageInvalid(), "true");
  await selectProductStages();
  await saveSlide("Save item");
  await persistedReload(text);
  await openSlideRecord({ kind: "Item", parent: PRODUCT, text });
  assert.equal(await checked("Development"), true);
  assert.equal(await checked("Testing"), true);
}

async function createEditDeleteItem(parent: ParentScenario, week: Week): Promise<void> {
  const text = `E2E ${parent.label} ${week.toLowerCase()} item`;
  await openLeadReport();
  await continueToWriteStep();
  await createItem(parent, week, { text });
  await persistedOverviewReload(text, parent);
  await openSlides();
  await openSlideRecord({ kind: "Item", parent, text });
  const edited = `${text} edited`;
  await fill(DESCRIPTION_LABEL, edited);
  await saveSlide("Save item");
  await persistedReload(edited);
  const record: SlideRecord = { kind: "Item", parent, text: edited };
  await openSlideRecord(record);
  assert.equal(await value("textbox", DESCRIPTION_LABEL), edited);
  await deleteSlideRecord(record, week === "Current" ? "Delete item?" : "Delete next-week item?");
}

async function switchToSingleStageProduct(text: string): Promise<void> {
  await select("Product", LEAD_FORM_FIXTURE.singleStageProductName);
  await waitText("Applied automatically");
  await assertSingleStageProduct();
  await assertItemExtras(RETAINED_NEXT_STEP, true);
  await saveSlide("Save item");
  await persistedReload(text);
  await openSlideRecord({
    kind: "Item",
    parent: {
      kind: "product",
      name: LEAD_FORM_FIXTURE.singleStageProductName,
    },
    text,
  });
}

async function switchBackToUnstagedProduct(text: string): Promise<void> {
  await select("Product", ACTIVITY.name);
  await assertModal(`Edit item — ${ACTIVITY.name}`);
  await assertNoItemStages();
  await assertItemExtras(RETAINED_NEXT_STEP, true);
  await saveSlide("Save item");
  await persistedReload(text);
  await openSlideRecord({ kind: "Item", parent: ACTIVITY, text });
  await assertNoItemStages();
  await assertItemExtras(RETAINED_NEXT_STEP, true);
  await click("Cancel");
  await waitNoModals();
}

async function itemParentChoicesKeepOwnership(): Promise<void> {
  const text = "E2E parent choice item";
  await openLeadReport();
  await continueToWriteStep();
  await createItem(ACTIVITY, "Current", { text });
  await openSlides();
  await openSlideRecord({ kind: "Item", parent: ACTIVITY, text });
  await resumeItem();
  await fill(NEXT_STEP_LABEL, RETAINED_NEXT_STEP);
  await setPriority(true);
  await switchToMultiStageProduct(text);
  await switchToSingleStageProduct(text);
  await switchBackToUnstagedProduct(text);
}

async function assertCompletedItemRejectsNextStep(): Promise<void> {
  await click("Done");
  await click("Save item");
  await waitText("A completed item cannot have a next step. Resume it or clear the plan.");
  assert.equal(await getAttr(await ref("textbox", NEXT_STEP_LABEL), "aria-invalid"), "true");
}

async function clearItemExtras(record: SlideRecord): Promise<void> {
  await fill(NEXT_STEP_LABEL, "");
  await setPriority(false);
  await saveSlide("Save item");
  await persistedReload(record.text);
  await openSlideRecord(record);
  await assertItemExtras("", false);
  assert.equal(await getAttr(await ref("button", "Done"), "aria-pressed"), "true");
  await click("Cancel");
  await waitNoModals();
}

async function itemNextStepAndPriorityPersistAndClear(): Promise<void> {
  const record: SlideRecord = {
    kind: "Item",
    parent: ACTIVITY,
    text: "E2E priority item",
  };
  await openLeadReport();
  await continueToWriteStep();
  await createItem(ACTIVITY, "Current", { text: record.text });
  await openSlides();
  await openSlideRecord(record);
  await resumeItem();
  assert.equal(await checked(PRIORITY_LABEL), false);
  await fill(NEXT_STEP_LABEL, "E2E next commitment");
  await setPriority(true);
  await saveSlide("Save item");
  await persistedReload(record.text);
  await openSlideRecord(record);
  await assertItemExtras("E2E next commitment", true);
  await assertCompletedItemRejectsNextStep();
  await clearItemExtras(record);
}

export function registerItemEditingCases(): void {
  for (const parent of PARENTS) {
    for (const week of ["Current", "Next"] as const) {
      void test(`${parent.label} ${week} items support create, edit and delete`, () =>
        createEditDeleteItem(parent, week));
    }
  }
  void test(
    "canonical item parent and stage choices preserve valid ownership",
    itemParentChoicesKeepOwnership,
  );
  void test(
    "canonical item next step and priority persist and clear",
    itemNextStepAndPriorityPersistAndClear,
  );
}
