import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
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
  roleText,
  saveDraft,
  scopedRef,
  waitClosed,
  waitDraftSaved,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import { openWriteStep } from "../../week-page.js";
import { assertPersistedItem, saveActivityUpdate } from "./draft-persistence.js";
import {
  clickCompletion,
  clickIn,
  namedScope,
  startActivityUpdate,
  SUBMIT_BUTTON,
} from "./entry-controls.js";
import {
  headLeadGroup,
  headLeadRow,
  openRequestChanges,
  respondToReopen,
  sendReopen,
} from "./reopen-actions.js";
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
const REOPEN_NOTE = "E2E reopen approval";
const CHANGES_REASON = "E2E reviewer requires a clearer delivery outcome";
const CONFIRM_SUBMISSION = { role: "alertdialog", name: "Confirm submission" };
const FEEDBACK_REGION = { role: "region", name: "Reviewer feedback" };

/** Cancels the confirmation dialog, submits, then reopens the report and has the request approved. */
async function submitThenReopen(): Promise<void> {
  await withTallViewport(async () => {
    await openPreviewStep();
    await clickCompletion("Submit");
    const dialog = namedScope(await waitScope(CONFIRM_SUBMISSION), CONFIRM_SUBMISSION);
    assert.match(dialog.snapshot, /unset statuses.*marked On Track/s);
    assert.match(dialog.snapshot, /Маркетинговый портал \/ DevOps/u);
    assert.equal(refsByRole(dialog, "button", "Set statuses first").length, 0);
    await clickIn(CONFIRM_SUBMISSION, "Cancel");
    await waitClosed(CONFIRM_SUBMISSION);
  });
  assert.equal(refsByRole(await snapshot(), "button", "Request reopen").length, 0);
  await submitReport();
  await reload();
  await waitText("Submitted");
  await assertSubmitted();
  await sendReopen(REOPEN_NOTE);
  await respondToReopen(REOPEN_NOTE, "Approve");
}

/** Checks the approved reopen: the report is editable again, entry line and Submit are back. */
async function assertReopenedIsEditable(): Promise<void> {
  await reload();
  await openWriteStep();
  await continueToWriteStep();
  await waitDraftSaved();
  await waitSnapshot(
    (data) => refsByRole(data, "textbox", entryLabel(LEAD_FORM_FIXTURE.activityName)).length === 1,
    "Expected the entry line to return after the reopen",
  );
  assert.equal(refsByRole(await snapshot(), "button", SUBMIT_BUTTON).length, 1);
}

/** Corrects one item after the reopen and submits the report again. */
async function correctAndResubmit(): Promise<void> {
  await startActivityUpdate(CORRECTION_TEXT);
  await saveActivityUpdate(CORRECTION_TEXT);
  await saveDraft();
  await assertPersistedItem(CORRECTION_TEXT);
  await submitReport(RESUBMITTED_ITEM_COUNT);
  await reload();
  await waitText("Submitted");
  await assertSubmitted();
}

/** Head opens the request-changes dialog, sends the reason and watches the queue row. */
async function headRequestsChanges(reason: string): Promise<void> {
  const session = headSession();
  try {
    const dialog = await openRequestChanges(session);
    await clickIn(dialog, "Request changes", session);
    await waitText("Enter a reason for the reporter.", session);
    const field = await scopedRef(dialog, "textbox", { name: "Reason for the reporter", session });
    assert.equal(await getAttr(field, "aria-invalid", session), "true");
    await command(["fill", field, reason], session);
    await clickIn(dialog, "Request changes", session);
    await waitClosed(dialog, session);
    await command(
      [
        "wait",
        "--fn",
        `Array.from(document.querySelectorAll('[data-testid="lead-queue-row"]')).some(element => element.textContent.includes(${JSON.stringify(LEAD_FORM_FIXTURE.leadDisplayName)}) && element.textContent.includes('Changes requested'))`,
      ],
      session,
    );
    const updated = await snapshot(session);
    assert.match(headLeadGroup(updated), /heading "Still in progress: \d+"/);
    assert.match(headLeadRow(updated).snapshot, /StaticText "Changes requested"/);
  } finally {
    await close(session);
  }
}

/** The Lead sees the requested changes and the reviewer's reason. */
async function assertLeadSeesReason(reason: string): Promise<void> {
  await reload();
  await openWriteStep();
  await continueToWriteStep();
  await waitText(reason);
  const contents = await roleText(FEEDBACK_REGION.role, FEEDBACK_REGION.name);
  assert(contents.includes(reason));
  assert(
    contents
      .toLowerCase()
      .includes(`Changes requested by ${LEAD_FORM_FIXTURE.headName}`.toLowerCase()),
  );
}

/** Revises the delivery outcome, resubmits, and the reason disappears from the Lead view. */
async function reviseAndResubmit(reason: string): Promise<void> {
  await startActivityUpdate(REVISED_TEXT);
  await saveActivityUpdate(REVISED_TEXT);
  await saveDraft();
  await assertPersistedItem(REVISED_TEXT);
  await submitReport(RESUBMITTED_ITEM_COUNT);
  await reload();
  await waitText("Submitted");
  await assertSubmitted();
  assert(!namedScope(await snapshot(), FEEDBACK_REGION).snapshot.includes(reason));
}

/** Head rejects the reopen request; the Lead report stays submitted and reopenable. */
async function assertHeadRejectionKeepsSubmitted(): Promise<void> {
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
}

export function registerSubmissionReviewCases(): void {
  void test("submit, reopen and resubmit restore editability", async () => {
    await openLeadReport();
    await continueToWriteStep();
    await prepareSubmission();
    await submitThenReopen();
    await assertReopenedIsEditable();
    await correctAndResubmit();
  });
  void test("Head rejection keeps the Lead report submitted", assertHeadRejectionKeepsSubmitted);
  void test("Head request changes returns reason to Lead", async () => {
    await openLeadReport();
    await continueToWriteStep();
    await prepareSubmission();
    await submitReport();
    await headRequestsChanges(CHANGES_REASON);
    await assertLeadSeesReason(CHANGES_REASON);
    await reviseAndResubmit(CHANGES_REASON);
  });
}
