import assert from "node:assert/strict";
import test from "node:test";

import { loginAsHead, openLeadReport } from "../../access.js";
import {
  close,
  command,
  getAttr,
  headSession,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  roleText,
  saveDraft,
  scopedRef,
  waitButton,
  waitClosed,
  waitDraftSaved,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import { assertPersistedItem, saveActivityUpdate } from "./draft-persistence.js";
import {
  clickCompletion,
  clickIn,
  namedScope,
  startActivityUpdate,
  SUBMIT_BUTTON,
} from "./entry-controls.js";
import { headLeadRow, respondToReopen, sendReopen } from "./reopen-actions.js";
import {
  assertSubmitted,
  openPreviewStep,
  prepareSubmission,
  submitReport,
  withTallViewport,
} from "./submission.js";

const CORRECTION_TEXT = "E2E correction after reopen";
const REVISED_TEXT = "E2E revised delivery outcome";
const RESUBMITTED_ITEM_COUNT = 7;

export function registerSubmissionReviewCases(): void {
  void test("submit, reopen and resubmit restore editability", async () => {
    await openLeadReport();
    await continueToWriteStep();
    await prepareSubmission();
    const confirmation = { role: "alertdialog", name: "Confirm submission" };
    await withTallViewport(async () => {
      await openPreviewStep();
      await clickCompletion("Submit");
      assert.match(
        namedScope(await waitScope(confirmation), confirmation).snapshot,
        /unset statuses.*marked On Track/s,
      );
      await clickIn(confirmation, "Cancel");
      await waitClosed(confirmation);
    });
    assert.equal(refsByRole(await snapshot(), "button", "Request reopen").length, 0);
    await submitReport();
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
    await sendReopen("E2E reopen approval");
    await respondToReopen("E2E reopen approval", "Approve");
    await reload();
    await continueToWriteStep();
    await waitDraftSaved();
    await waitSnapshot(
      (data) =>
        refsByRole(data, "textbox", entryLabel(LEAD_FORM_FIXTURE.activityName)).length === 1,
      "Expected the entry line to return after the reopen",
    );
    assert.equal(refsByRole(await snapshot(), "button", SUBMIT_BUTTON).length, 1);
    await startActivityUpdate(CORRECTION_TEXT);
    await saveActivityUpdate(CORRECTION_TEXT);
    await saveDraft();
    await assertPersistedItem(CORRECTION_TEXT);
    await submitReport(RESUBMITTED_ITEM_COUNT);
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
  });
  void test("Head rejection keeps the Lead report submitted", async () => {
    await openLeadReport();
    await continueToWriteStep();
    await prepareSubmission();
    await submitReport();
    await sendReopen("E2E rejected reopen");
    await respondToReopen("E2E rejected reopen", "Reject");
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
    assert.equal(refsByRole(await snapshot(), "button", "Request reopen").length, 1);
  });
  void test("Head request changes returns reason to Lead", async () => {
    await openLeadReport();
    await continueToWriteStep();
    await prepareSubmission();
    await submitReport();
    const reason = "E2E reviewer requires a clearer delivery outcome";
    const session = headSession();
    try {
      await loginAsHead(session);
      await waitText("Review queue", session);
      const toggle = `Details for ${LEAD_FORM_FIXTURE.leadDisplayName}`;
      const requestChanges = `Request changes from ${LEAD_FORM_FIXTURE.leadDisplayName}`;
      // The server page shows the queue before it takes presses.
      await command(
        ["wait", "--fn", "document.querySelector('.page-controls:enabled') !== null"],
        session,
      );
      await command(
        ["click", oneRef(headLeadRow(await snapshot(session)), "button", toggle)],
        session,
      );
      await waitButton(requestChanges, { session });
      await command(
        ["click", oneRef(headLeadRow(await snapshot(session)), "button", requestChanges)],
        session,
      );
      const dialog = {
        role: "dialog",
        name: requestChanges,
      };
      await clickIn(dialog, "Request changes", session);
      await waitText("Enter a reason for the reporter.", session);
      const field = await scopedRef(dialog, "textbox", "Reason for the reporter", session);
      assert.equal(await getAttr(field, "aria-invalid", session), "true");
      await command(["fill", field, reason], session);
      await clickIn(dialog, "Request changes", session);
      await waitClosed(dialog, session);
      await command(
        [
          "wait",
          "--fn",
          `Array.from(document.getElementsByTagName('li')).some(element => element.textContent.includes(${JSON.stringify(LEAD_FORM_FIXTURE.leadDisplayName)}) && element.textContent.includes('In progress') && element.textContent.includes('Changes requested'))`,
        ],
        session,
      );
      const updatedLead = headLeadRow(await snapshot(session));
      assert.match(updatedLead.snapshot, /StaticText "In progress"/);
      assert.match(updatedLead.snapshot, /StaticText "Changes requested"/);
    } finally {
      await close(session);
    }
    await reload();
    await continueToWriteStep();
    await waitText(reason);
    const contents = await roleText("region", "Reviewer feedback");
    assert(contents.includes(reason));
    assert(
      contents
        .toLowerCase()
        .includes(`Changes requested by ${LEAD_FORM_FIXTURE.headName}`.toLowerCase()),
    );
    await startActivityUpdate(REVISED_TEXT);
    await saveActivityUpdate(REVISED_TEXT);
    await saveDraft();
    await assertPersistedItem(REVISED_TEXT);
    await submitReport(RESUBMITTED_ITEM_COUNT);
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
    assert(
      !namedScope(await snapshot(), {
        role: "region",
        name: "Reviewer feedback",
      }).snapshot.includes(reason),
    );
  });
}
