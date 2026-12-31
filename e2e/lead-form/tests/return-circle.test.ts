// The whole circle of one record: the reporter writes it, the Head returns the
// section with a reason, the reporter corrects and resubmits, the Head publishes
// and a Viewer reads the corrected record (openspec: returned-section-email).
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout } from "node:timers/promises";

import { DEV_LOGIN_EMAIL_BY_ROLE } from "@weeklyreport/shared";

import { loginAsHead, openLeadReport } from "../access.js";
import { close, command, findRole, headSession, open, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  roleText,
  scopedRef,
  waitButton,
  waitClosed,
  waitScope,
} from "../helpers.js";
import { clickIn, fillIn } from "./lifecycle/entry-controls.js";
import { openRequestChanges, openRevokeSubmission } from "./lifecycle/reopen-actions.js";
import { prepareSubmission, submitReport } from "./lifecycle/submission.js";
import { openSlides } from "./sections/form-controls.js";
import { createItem, openSlideRecord, saveSlide } from "./sections/slide-records.js";

registerE2eHooks();

const PRODUCT = { kind: "product", name: LEAD_FORM_FIXTURE.singleStageProductName } as const;
const FIRST_WORDING = "E2E circle first wording";
const REVISED_WORDING = "E2E circle corrected wording";
const REASON = "E2E circle return: name the delivered result";
const PUBLISH_DIALOG = { role: "alertdialog", name: "Publish report?" } as const;
const ITEMS_AFTER_SECOND_ENTRY = 10;

async function writeAndSubmit(): Promise<void> {
  await openLeadReport();
  await continueToWriteStep();
  await createItem(PRODUCT, "Current", { text: FIRST_WORDING });
  await prepareSubmission(PRODUCT.name);
  await submitReport();
}

async function returnSection(): Promise<void> {
  const session = headSession();
  const dialog = await openRequestChanges(session);
  await command(
    [
      "fill",
      await scopedRef(dialog, "textbox", { name: "Reason for the reporter", session }),
      REASON,
    ],
    session,
  );
  await clickIn(dialog, "Request changes", session);
  await waitClosed(dialog, session);
  await close(session);
}

async function resumeReturnedDraft(): Promise<void> {
  // Start at the draft entry point without the review step left by submission.
  await openLeadReport("overview");
  await continueToWriteStep();
  await waitText(REASON);
}

async function correctAndResubmit(): Promise<void> {
  await resumeReturnedDraft();
  assert.ok((await roleText("region", "Reviewer feedback")).includes(REASON));
  await openSlides();
  await openSlideRecord({ kind: "Item", parent: PRODUCT, text: FIRST_WORDING });
  const editor = { role: "dialog", name: `Edit item — ${PRODUCT.name}` };
  await fillIn(editor, /^Description/u, REVISED_WORDING);
  await saveSlide("Save item");
  await openLeadReport();
  await continueToWriteStep();
  await waitText(REVISED_WORDING);
  await submitReport();
}

async function publish(): Promise<void> {
  const session = headSession();
  await loginAsHead(session);
  await open(`/head/report/${LEAD_FORM_FIXTURE.reportId}`, session);
  // The server can render Publish before the page accepts interaction.
  await command(
    ["wait", "--fn", "Boolean(document.querySelector('[data-testid=nav-identity]:enabled'))"],
    session,
  );
  await waitButton("Publish", { session, busy: false });
  await findRole("button", "Publish", { action: "click", session });
  await waitScope(PUBLISH_DIALOG, session);
  const confirm = await scopedRef(PUBLISH_DIALOG, "button", {
    name: /^Publish(?: anyway)?$/u,
    session,
  });
  await command(["click", confirm], session);
  await waitText("Period published and closed for edits", session);
  await close(session);
}

async function assertViewerReads(): Promise<void> {
  const session = headSession();
  const email = encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE.viewer);
  await open(`/auth/dev-login?role=viewer&email=${email}`, session);
  await command(
    ["wait", "--fn", "Boolean(document.querySelector('[data-testid=nav-identity]'))"],
    session,
  );
  await open(`/reports/${LEAD_FORM_FIXTURE.reportId}`, session);
  await waitText(REVISED_WORDING, session);
  assert.ok(!(await snapshot(session)).snapshot.includes(FIRST_WORDING));
}

void test("a returned record is corrected, published and read by a viewer", async () => {
  await writeAndSubmit();
  await returnSection();
  await correctAndResubmit();
  await publish();
  await assertViewerReads();
});

async function returnedFieldTop(): Promise<number> {
  const { result } = await command([
    "eval",
    `(() => {
      const field = document.querySelector('textarea[data-overview-focus^="add:"]');
      const port = field.closest('.lead-completion-scrollport');
      return field.getBoundingClientRect().top + port.scrollTop;
    })()`,
  ]);
  assert.ok(typeof result === "number" && result > 0);
  return result;
}

async function revokeWithoutVerdict(returnedAt: number): Promise<void> {
  const session = headSession();
  const dialog = await openRevokeSubmission(session);
  await waitScope(dialog, session);
  // Cross the ten-second timestamp tolerance of the original verdict transaction.
  const remaining = returnedAt + 10_001 - Date.now();
  if (remaining > 0) await setTimeout(remaining);
  await clickIn(dialog, "Revoke", session);
  await waitClosed(dialog, session);
  await close(session);
}

void test("the first saved record keeps the return reason, mark and field position", async () => {
  await command(["set", "viewport", "1440", "900"]);
  await writeAndSubmit();
  await returnSection();
  const returnedAt = Date.now();
  await resumeReturnedDraft();
  const mark = "Boolean(document.querySelector('[data-testid=nav-returned-mark]'))";
  await command(["wait", "--fn", mark]);
  const before = await returnedFieldTop();
  await createItem(PRODUCT, "Current", { text: "E2E additional delivery detail" });
  assert.ok(Math.abs((await returnedFieldTop()) - before) <= 1);
  assert.ok((await roleText("region", "Reviewer feedback")).includes(REASON));
  assert.equal((await command(["eval", mark])).result, true);
  await submitReport(ITEMS_AFTER_SECOND_ENTRY);
  await command(["wait", "--fn", `!${mark}`]);
  assert.ok(!(await snapshot()).snapshot.includes(REASON));
  await revokeWithoutVerdict(returnedAt);
  await openLeadReport();
  await continueToWriteStep();
  await waitText("E2E additional delivery detail");
  assert.equal((await command(["eval", mark])).result, false);
  assert.ok(!(await snapshot()).snapshot.includes(REASON));
});
