import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import {
  command,
  findRole,
  getUrl,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopedRef,
  waitButton,
  waitClosed,
  waitNotification,
  waitScope,
} from "../../helpers.js";
import { readSlides } from "../slide-deck.js";
import { postCount, reportActionsDisabled } from "./draft-persistence.js";
import {
  ADD_FORM,
  assertPendingSubmissionActions,
  clearEntry,
  ENTRY_TEXT,
  inputValue,
  startActivityUpdate,
  statusName,
  VIEW_MODE,
  WEEKLY_EDIT,
} from "./entry-controls.js";

async function checkPendingInputHoldsActions(): Promise<void> {
  const text = "E2E pending input";
  await openLeadReport();
  await continueToWriteStep();
  await startActivityUpdate(text);
  await waitText("Save or discard the open change before using report actions.");
  assertPendingSubmissionActions(await snapshot());
  assert.equal(await reportActionsDisabled(), true);
  assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
  // There is no discard dialog: Escape clears the entry and a second Escape
  // on the empty entry closes the form.
  await clearEntry();
  await waitNotification("Entry cleared.");
  const undo = await scopedRef(
    { role: "region", name: "Notifications alt+T" },
    { role: "button", name: "Undo" },
  );
  await command(["click", undo]);
  assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
  assert.equal(await reportActionsDisabled(), true);
  await clearEntry();
  await command(["press", "Escape"]);
  await waitClosed(ADD_FORM);
  assert.equal(await reportActionsDisabled(), false);
}

async function viewSlidesWithPendingInput(text: string, path: string): Promise<void> {
  const deck = {
    role: "group",
    name: "Status slide deck (use arrow keys to navigate slides)",
  };
  await command(["network", "requests"]);
  await command(["network", "requests", "--clear"]);
  await findRole("link", "Slides", { action: "click" });
  await command(["wait", "--url", "**/reporter/report**mode=slides**"]);
  const slidesUrl = new URL(await getUrl());
  assert.equal(slidesUrl.pathname, path);
  assert.equal(slidesUrl.searchParams.get("mode"), "slides");
  await waitScope(deck);
  const slides = await readSlides();
  assert(slides.includes(LEAD_FORM_FIXTURE.currentText));
  assert(!slides.includes(text), `Unsaved text on the slides: ${slides}`);
  assert.equal(await postCount("reports.saveDraft"), 0);
}

async function returnToReportView(path: string): Promise<void> {
  await command(["click", await scopedRef(VIEW_MODE, { role: "link", name: "Report" })]);
  await command(["wait", "--url", `**${path}`]);
  assert.equal(new URL(await getUrl()).pathname, path);
  assert.equal(new URL(await getUrl()).search, "");
}

async function assertEntryNeverSaved(text: string): Promise<void> {
  await reload();
  await continueToWriteStep();
  await waitButton(WEEKLY_EDIT);
  const persisted = await snapshot();
  assert(persisted.snapshot.includes(LEAD_FORM_FIXTURE.currentText));
  assert(!persisted.snapshot.includes(text));
  assert.equal(scopeCount(persisted, "form", ADD_FORM.name), 0);
  assert.equal(refsByRole(persisted, "button", statusName(text)).length, 0);
  assert.equal(await postCount("reports.saveDraft"), 0);
}

async function checkPendingInputKeptAcrossSlides(): Promise<void> {
  const text = "E2E uncommitted input kept across the slides";
  const path = `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`;
  await openLeadReport();
  await continueToWriteStep();
  await startActivityUpdate(text);
  await viewSlidesWithPendingInput(text, path);
  await returnToReportView(path);
  await continueToWriteStep();
  await waitScope(ADD_FORM);
  await waitClosed({ role: "region", name: "Unsaved update recovery" });
  assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
  assert.equal(scopeCount(await snapshot(), "region", "Unsaved update recovery"), 0);
  await clearEntry();
  await command(["press", "Escape"]);
  await waitClosed(ADD_FORM);
  await assertEntryNeverSaved(text);
}

export function registerPendingNavigationCases(): void {
  void test(
    "pending edits hold competing write actions and survive a cleared entry",
    checkPendingInputHoldsActions,
  );
  void test(
    "moving to the slides keeps pending input without asking or changing the saved report",
    checkPendingInputKeptAcrossSlides,
  );
}
