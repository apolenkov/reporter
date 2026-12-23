import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import { getAttr, waitText } from "../../browser.js";
import { continueToWriteStep } from "../../helpers.js";
import {
  checked,
  DECISION_DIALOG,
  fill,
  openSlides,
  type ParentCase,
  PARENTS,
  persistedReload,
  ref,
  type SlideRecord,
  value,
} from "./form-controls.js";
import {
  createDecision,
  createRisk,
  deadlineValue,
  selectRiskSeverity,
  setDeadline,
} from "./risk-decision-forms.js";
import { deleteSlideRecord, openSlideRecord, saveSlide } from "./slide-records.js";

const MITIGATION_LABEL = "Mitigation *";

async function createEditDeleteRisk(parent: ParentCase): Promise<void> {
  const text = `E2E ${parent.kind} risk`;
  await openLeadReport();
  await continueToWriteStep();
  await createRisk(parent, text);
  await openSlides();
  const record: SlideRecord = { kind: "Risk", parent, text };
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Risk *"), text);
  assert.equal(await value("textbox", "Impact *"), `${text} impact`);
  assert.equal(await value("textbox", MITIGATION_LABEL), `${text} mitigation`);
  if (parent.kind === "product") {
    assert.equal(await checked("Development"), true);
    assert.equal(await checked("Testing"), true);
  }
  await fill("Impact *", `${text} changed impact`);
  await fill(MITIGATION_LABEL, `${text} changed mitigation`);
  await selectRiskSeverity("Blocked");
  await saveSlide("Save risk");
  await persistedReload(text);
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Impact *"), `${text} changed impact`);
  assert.equal(await value("textbox", MITIGATION_LABEL), `${text} changed mitigation`);
  assert.equal(await getAttr(await ref("button", "Blocked"), "aria-pressed"), "true");
  await deleteSlideRecord(record, "Delete risk?");
}

async function createEditDeleteDecision(parent: ParentCase): Promise<void> {
  const text = `E2E ${parent.kind} decision`;
  await openLeadReport();
  await continueToWriteStep();
  await createDecision(parent, text);
  await openSlides();
  const record: SlideRecord = { kind: "Decision", parent, text };
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Decision *"), text);
  assert.equal(await value("textbox", "Impact *"), `${text} impact`);
  assert.equal(await deadlineValue(), "2000-01-01");
  // The inline form accepts any date; the slide editor flags a past one.
  await waitText("Deadline is in the past.");
  if (parent.kind === "product") {
    assert.equal(await checked("Development"), true);
    assert.equal(await checked("Testing"), true);
  }
  await fill("Impact *", `${text} changed impact`);
  await setDeadline(DECISION_DIALOG, "", "Impact *");
  await saveSlide("Save decision");
  await persistedReload(text);
  await openSlideRecord(record);
  assert.equal(await value("textbox", "Impact *"), `${text} changed impact`);
  assert.equal(await deadlineValue(), "");
  await deleteSlideRecord(record, "Delete decision?");
}

export function registerRiskDecisionEditingCases(): void {
  for (const parent of PARENTS) {
    void test(`${parent.kind} risks support create, edit and delete`, () =>
      createEditDeleteRisk(parent));
  }
  for (const parent of PARENTS) {
    void test(`${parent.kind} decisions support create, edit and delete`, () =>
      createEditDeleteDecision(parent));
  }
}
