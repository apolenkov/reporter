import assert from "node:assert/strict";

import { command, findRole, refsByRole, snapshot, waitText } from "../../browser.js";
import {
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  openEntry,
  roleText,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import { openReviewStep } from "../../week-page.js";
import {
  clickCompletion,
  clickIn,
  namedScope,
  RETRY_SAVE,
  type Scope,
  statusName,
  SUBMIT_BUTTON,
} from "./entry-controls.js";

export const SUBMISSION_ACTIVITIES = [
  LEAD_FORM_FIXTURE.activityName,
  "Исследование новых интеграций",
  "Технический долг и рефакторинг",
] as const;

export async function prepareSubmission(filledUnit?: string): Promise<void> {
  for (const name of [
    ...SUBMISSION_ACTIVITIES,
    LEAD_FORM_FIXTURE.catalogProductName,
    LEAD_FORM_FIXTURE.singleStageProductName,
  ]) {
    if (name !== filledUnit) await addCurrentCommitment(name);
  }
  await confirmCarriedItem();
  await waitSnapshot(
    (data) =>
      !data.snapshot.includes("to fix") && refsByRole(data, "button", "Next → Review").length === 1,
    "Expected no remaining blockers before submit",
  );
}

async function addCurrentCommitment(productName: string): Promise<void> {
  const form = {
    role: "form",
    name: `Add item for ${productName}, current week`,
  };
  await openEntry(productName);
  await command([
    "fill",
    oneRef(await snapshot(), "textbox", entryLabel(productName)),
    `E2E current commitment for ${productName}`,
  ]);
  await waitScope(form);
  if (productName === LEAD_FORM_FIXTURE.catalogProductName) {
    // The stage chooser starts on Planning; pick Development only.
    await clickIn(form, "Stage: Planning");
    const stages = { role: "toolbar", name: "Stage" };
    await clickIn(stages, "Development");
    await clickIn(stages, "Planning");
    await command(["press", "Escape"]);
    await waitClosed(stages);
  } else {
    // Neither stage-less objects nor objects with one owned stage offer a chooser.
    assert.equal(refsByRole(namedScope(await snapshot(), form), "button", /^Stage: /).length, 0);
  }
  await clickIn(form, "Save");
  await waitClosed(form);
}

// A suggested continuation needs a status before submission: the lead picks
// the one it already shows; no separate Confirm action exists.
async function confirmCarriedItem(): Promise<void> {
  const status = `All statuses: ${LEAD_FORM_FIXTURE.carriedText}`;
  const unset = `Carried status unconfirmed`;
  const row = scopeSnapshot(
    await snapshot(),
    "article",
    `Product ${LEAD_FORM_FIXTURE.carriedProductName}`,
  );
  await command(["click", oneRef(row, "button", unset)]);
  await findRole("menuitem", "In progress", { action: "click" });
  await waitSnapshot(
    (data) => refsByRole(data, "button", status).length === 1,
    "Expected the status choice to confirm the carried item",
  );
  await saveDraft();
}

const CONFIRM_SUBMIT = /^Submit(?: and mark On Track)?$/u;
const PREVIEW_REGION = { role: "region", name: "Section preview before submission" } as const;

export async function openPreviewStep(): Promise<void> {
  if (scopeCount(await snapshot(), PREVIEW_REGION.role, PREVIEW_REGION.name) === 1) return;
  await openReviewStep();
  await waitScope(PREVIEW_REGION);
}

/**
 * The submit confirmation lists every unset status and is taller than a short
 * window, so its action buttons need a tall viewport to be clickable.
 */
export async function withTallViewport(task: () => Promise<void>): Promise<void> {
  const size = await command(["eval", "({ width: innerWidth, height: innerHeight })"]);
  const { width, height } = size.result as { width: number; height: number };
  await command(["set", "viewport", String(width), "1400"]);
  try {
    await task();
  } finally {
    await command(["set", "viewport", String(width), String(height)]);
  }
}

// Four seeded items plus one for each of the five empty reporting units.
const DEFAULT_CURRENT_ITEM_COUNT = 9;

export async function submitReport(currentCount = DEFAULT_CURRENT_ITEM_COUNT): Promise<void> {
  const confirmation = { role: "alertdialog", name: "Confirm submission" };
  await withTallViewport(async () => {
    await openPreviewStep();
    await clickCompletion("Submit");
    await confirmAndWait(confirmation, currentCount);
  });
  await waitText("Submitted");
  await assertSubmitted();
}

async function confirmAndWait(confirmation: Scope, currentCount: number): Promise<void> {
  // The dialog follows the press in the next render, so read it only once it is there.
  await waitScope(confirmation);
  const contents = await roleText("alertdialog", confirmation.name);
  assert.match(contents, new RegExp(String.raw`\b${currentCount}\s*current week items\b`));
  assert.match(contents, /\b3\s*next week items\b/);
  assert.match(contents, /\b1\s*risk\b/);
  assert.match(contents, /\b2\s*decisions\b/);
  assert.match(contents, /Your report will be locked/);
  await clickIn(confirmation, CONFIRM_SUBMIT);
  await waitText("Report submitted");
  await waitClosed(confirmation);
}

export async function assertSubmitted(): Promise<void> {
  const data = await snapshot();
  assert.match(data.snapshot, /Submitted/);
  assert.equal(refsByRole(data, "button", "Save draft now").length, 0);
  assert.equal(refsByRole(data, "button", RETRY_SAVE).length, 0);
  assert.equal(refsByRole(data, "button", "Next → Review").length, 0);
  assert.equal(refsByRole(data, "button", SUBMIT_BUTTON).length, 0);
  assert.equal(refsByRole(data, "button", "What to fix").length, 0);
  assert.equal(refsByRole(data, "button", "Submit report").length, 0);
  assert.equal(refsByRole(data, "textbox", entryLabel(LEAD_FORM_FIXTURE.activityName)).length, 0);
  assert.equal(refsByRole(data, "button", statusName(LEAD_FORM_FIXTURE.currentText)).length, 0);
  assert.equal(refsByRole(data, "button", /: Edit text, /).length, 0);
}
