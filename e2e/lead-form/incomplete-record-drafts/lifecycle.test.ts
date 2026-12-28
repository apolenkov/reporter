import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../access.js";
import { close, command, headSession, refsByRole, snapshot } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopeSnapshot,
  setOffline,
  waitClosed,
  waitNotification,
  waitSnapshot,
} from "../helpers.js";
import { scopeSnapshots } from "../overview/snapshot-scope.js";
import { registerAutosaveCases } from "../tests/lifecycle/autosave.js";
import {
  assertConflictingSave,
  assertPreviousControls,
  previousMarketingPlan,
  previousPlanData,
  saveConcurrentLeadUpdate,
} from "../tests/lifecycle/concurrent-edit.js";
import {
  assertModalSubmissionLocked,
  assertPersistedItem,
  postCount,
  reportActionsDisabled,
  waitBackgroundStatus,
} from "../tests/lifecycle/draft-persistence.js";
import {
  clickIn,
  disabledRef,
  fillIn,
  inputValue,
  namedScope,
  openItemEditor,
} from "../tests/lifecycle/entry-controls.js";
import { registerFieldLimitsCases } from "../tests/lifecycle/field-limits.js";
import { registerItemLimitsCases } from "../tests/lifecycle/item-limits.js";
import { registerPendingNavigationCases } from "../tests/lifecycle/pending-navigation.js";
import { registerReopenRequestsCases } from "../tests/lifecycle/reopen-requests.js";
import { registerSubmissionReviewCases } from "../tests/lifecycle/submission-review.js";

registerE2eHooks();
registerAutosaveCases();
registerPendingNavigationCases();
void test("concurrent Lead edits recover unsaved input without overwriting the saved report", async () => {
  const form = {
    role: "form",
    name: `This week update for ${LEAD_FORM_FIXTURE.productName}`,
  };
  const recovery = { role: "region", name: "Unsaved update recovery" };
  const localText = "E2E unconfirmed first-session update";
  const serverText = "E2E authoritative second-session update";
  const peerSession = headSession();
  await openLeadReport();
  await continueToWriteStep();
  const initialPrevious = previousMarketingPlan(await snapshot());
  const previous = previousPlanData(initialPrevious);
  assertPreviousControls(initialPrevious, true);
  await openItemEditor(LEAD_FORM_FIXTURE.currentText);
  await fillIn(form, "Description *", localText);
  await command(["network", "requests"]);
  await command(["network", "requests", "--clear"]);
  try {
    try {
      // Offline reads keep the first session's loaded version until its save
      // captures that version; the second session writes through the real UI.
      await setOffline(true);
      await saveConcurrentLeadUpdate(form, serverText, peerSession);
      assert.equal(await inputValue(form, "Description *"), localText);
      await clickIn(form, "Save");
      // The modal editor hides the status line from the accessibility tree.
      await waitBackgroundStatus("You’re offline — changes will save when the connection returns");
      assert.equal(await postCount("reports.saveDraft"), 0);
    } finally {
      await setOffline(false);
    }
    // A resume that raced the network coming back fails once; save again.
    await command([
      "wait",
      "--fn",
      `document.querySelector('section[aria-label="Unsaved update recovery"]') !== null || Array.from(document.querySelectorAll('[role="alert"]')).some(element => element.textContent?.startsWith('Save failed'))`,
      "--timeout",
      "25000",
    ]);
    if (scopeCount(await snapshot(), recovery.role, recovery.name) === 0) {
      await clickIn(form, "Save");
    }
    await waitSnapshot(
      (data) =>
        scopeCount(data, recovery.role, recovery.name) === 1 &&
        scopeCount(
          scopeSnapshot(data, recovery.role, recovery.name),
          "StaticText",
          "This update changed while you were editing. Your unsaved input is kept below and has not overwritten those changes.",
        ) > 0,
      "Expected unconfirmed update in Unsaved update recovery",
    );
    await waitNotification(
      "This section was changed elsewhere. Reloaded the latest version — re-apply your changes and save again.",
    );
    const settled = await snapshot();
    for (const status of scopeSnapshots(settled, "status")) {
      assert.equal(scopeCount(status, "StaticText", "Saving draft"), 0);
      assert.equal(
        scopeCount(
          status,
          "StaticText",
          "You’re offline — changes will save when the connection returns",
        ),
        0,
      );
    }
    await assertConflictingSave();
    const data = await snapshot();
    const retained = namedScope(data, recovery);
    disabledRef(retained, "button", "Save");
    assert.equal(await inputValue(form, "Description *"), localText);
    assert(retained.snapshot.includes("Saving is disabled"));
    // The recovery editor is modal, so inspect the hidden background DOM.
    const background = await command([
      "eval",
      `(() => {
      const article = document.querySelector(${JSON.stringify(`article[aria-label="Product ${LEAD_FORM_FIXTURE.productName}"]`)});
      const prior = [...(article?.querySelectorAll('[role="group"][aria-label^="Planned last week: "]') ?? [])].find(element => element.textContent?.includes(${JSON.stringify(LEAD_FORM_FIXTURE.previousText)}));
      const label = prior?.getAttribute('aria-label');
      return { text: article?.textContent, hidden: Boolean(article?.closest('[aria-hidden="true"], [inert]')), priorLabel: label, priorText: prior?.textContent, priorButtons: [...(prior?.querySelectorAll('button') ?? [])].filter(button => !button.closest('[inert], [aria-hidden="true"]')).map(button => button.getAttribute('aria-label') ?? button.textContent?.trim()) };
    })()`,
    ]);
    assert(typeof background.result === "object" && background.result !== null);
    const state = background.result as Record<string, unknown>;
    assert.equal(state.hidden, true);
    assert(typeof state.text === "string" && state.text.includes(serverText));
    assert(!state.text.includes(localText));
    assert.equal(
      typeof state.priorLabel === "string"
        ? state.priorLabel.replaceAll(/\s+/g, "").toLowerCase()
        : state.priorLabel,
      previous.period.replaceAll(/\s+/g, "").toLowerCase(),
    );
    assert(typeof state.priorText === "string");
    // The answer prompt belongs to the answer controls, which the open
    // recovery suspends; the plan's own text must stay.
    const missing = previous.values.filter(
      (value) => value !== "What about it?" && !(state.priorText as string).includes(value),
    );
    assert.deepEqual(missing, [], `Prior plan text lost: ${JSON.stringify(missing)}`);
    // Answer controls may stay rendered, but none may be reachable behind
    // the modal recovery editor.
    assert(Array.isArray(state.priorButtons));
    assert(
      !state.priorButtons.some(
        (name: unknown) =>
          typeof name === "string" &&
          /^(?:All statuses: |Mark done: |Choose outcome: )|^(?:Done|Continue this week|Move to next week|Paused…|Won’t do…)$/u.test(
            name,
          ),
      ),
    );
    assert.equal(refsByRole(data, "textbox", /^(?:Add what happened|Plan something) — /).length, 0);
    assert.equal(
      refsByRole(data, "button", /^(?:All statuses: |Mark done: |Choose outcome: )/).length,
      0,
    );
    await assertModalSubmissionLocked();
    assert.equal(await reportActionsDisabled(), true);
    await clickIn(recovery, "Cancel");
    await clickIn({ role: "alertdialog", name: "Discard changes?" }, "Discard");
    await waitClosed(form);
    await waitClosed(recovery);
    assert.equal(await reportActionsDisabled(), false);
    await assertPersistedItem(serverText);
    const persisted = await snapshot();
    assert(!persisted.snapshot.includes(localText));
    assert.equal(scopeCount(persisted, "region", recovery.name), 0);
    const persistedPrevious = previousMarketingPlan(persisted);
    assert.deepEqual(previousPlanData(persistedPrevious), previous);
    assertPreviousControls(persistedPrevious, true);
    assert.ok((await postCount("reports.saveDraft")) >= 1);
  } finally {
    await close(peerSession);
  }
});
registerSubmissionReviewCases();
registerReopenRequestsCases();
registerItemLimitsCases();
registerFieldLimitsCases();
