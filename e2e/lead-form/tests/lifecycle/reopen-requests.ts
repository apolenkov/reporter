import assert from "node:assert/strict";
import test from "node:test";

import { MAX_REOPEN_REASON_LENGTH } from "@weeklyreport/shared";

import { loginAsHead, openLeadReport } from "../../access.js";
import {
  close,
  command,
  findRole,
  getAttr,
  headSession,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  clickBackdrop,
  continueToWriteStep,
  oneRef,
  roleText,
  scopeCount,
  scopedRef,
  setOffline,
  waitButton,
  waitClosed,
  waitNotification,
} from "../../helpers.js";
import { postCount } from "./draft-persistence.js";
import {
  clickDisabledButton,
  clickIn,
  disabledRef,
  fillIn,
  inputValue,
  namedScope,
  REOPEN_ROUTE,
  REQUEST_REOPEN_LABEL,
  scopePredicate,
} from "./entry-controls.js";
import { reopenRow } from "./reopen-actions.js";
import { assertSubmitted, prepareSubmission, submitReport } from "./submission.js";

const REASON_FIELD_LABEL = "Reason (optional)";
const SEND_REQUEST_LABEL = "Send request";
const REOPEN_SENT_MESSAGE = "Reopen request sent to Head";
const REOPEN_DIALOG = { role: "dialog", name: REQUEST_REOPEN_LABEL };

async function assertPendingReopen(reason: string): Promise<void> {
  const data = await snapshot();
  const dialog = namedScope(data, { role: "dialog", name: REQUEST_REOPEN_LABEL });
  for (const [role, name] of [
    ["textbox", REASON_FIELD_LABEL],
    ["button", "Cancel"],
    ["button", "Sending…"],
  ] as const)
    disabledRef(dialog, role, name);
  assert.equal(await getAttr(oneRef(dialog, "button", "Sending…"), "aria-busy"), "true");
  assert.equal(
    await inputValue({ role: "dialog", name: REQUEST_REOPEN_LABEL }, REASON_FIELD_LABEL),
    reason,
  );
  assert.equal(scopeCount(data, "alertdialog"), 0);
  assert.equal(await postCount("leadForm.requestReopen"), 0);
}

async function openReopenDialog(): Promise<void> {
  await openLeadReport();
  await continueToWriteStep();
  await prepareSubmission();
  await submitReport();
  await findRole("button", REQUEST_REOPEN_LABEL, { action: "click" });
}

/** Reads the reason field's aria-invalid in the open reopen dialog. */
async function assertReasonValidity(invalid: "true" | "false"): Promise<void> {
  assert.equal(
    await getAttr(
      await scopedRef(REOPEN_DIALOG, { role: "textbox", name: REASON_FIELD_LABEL }),
      "aria-invalid",
    ),
    invalid,
  );
}

async function assertReasonLengthLimit(): Promise<void> {
  await fillIn(REOPEN_DIALOG, REASON_FIELD_LABEL, "x".repeat(MAX_REOPEN_REASON_LENGTH + 1));
  await assertReasonValidity("true");
  assert.equal(
    (
      await command([
        "is",
        "enabled",
        await scopedRef(REOPEN_DIALOG, { role: "button", name: SEND_REQUEST_LABEL }),
      ])
    ).enabled,
    false,
  );
  assert.match(
    namedScope(await snapshot(), REOPEN_DIALOG).snapshot,
    /501 \/ 500 characters.*1 over the limit/,
  );
  await fillIn(REOPEN_DIALOG, REASON_FIELD_LABEL, "r".repeat(MAX_REOPEN_REASON_LENGTH));
  await assertReasonValidity("false");
}

async function assertDirtyCancelAsksFirst(): Promise<void> {
  await clickIn(REOPEN_DIALOG, "Cancel");
  await clickIn({ role: "alertdialog", name: "Discard changes?" }, "Keep editing");
  assert.equal(
    await inputValue(REOPEN_DIALOG, REASON_FIELD_LABEL),
    "r".repeat(MAX_REOPEN_REASON_LENGTH),
  );
  await clickIn(REOPEN_DIALOG, "Cancel");
  await clickIn({ role: "alertdialog", name: "Discard changes?" }, "Discard");
  await waitClosed(REOPEN_DIALOG);
  await findRole("button", REQUEST_REOPEN_LABEL, { action: "click" });
  assert.equal(await inputValue(REOPEN_DIALOG, REASON_FIELD_LABEL), "");
}

async function assertFailedSendKeepsReason(reason: string): Promise<void> {
  await fillIn(REOPEN_DIALOG, REASON_FIELD_LABEL, reason);
  await command(["network", "route", REOPEN_ROUTE, "--abort"]);
  try {
    await clickIn(REOPEN_DIALOG, SEND_REQUEST_LABEL);
    await command([
      "wait",
      "--fn",
      `Array.from(document.getElementsByTagName('*')).some(element => ${scopePredicate(REOPEN_DIALOG)} && Array.from(element.getElementsByTagName('p')).some(message => message.getAttribute('role') === 'alert' && message.textContent.trim().length > 0))`,
    ]);
    assert.equal(await inputValue(REOPEN_DIALOG, REASON_FIELD_LABEL), reason);
    assert.equal(
      (
        await command([
          "is",
          "enabled",
          await scopedRef(REOPEN_DIALOG, { role: "button", name: SEND_REQUEST_LABEL }),
        ])
      ).enabled,
      true,
    );
  } finally {
    await command(["network", "unroute", REOPEN_ROUTE]);
  }
}

async function assertHeadSeesPendingReason(reason: string): Promise<void> {
  const session = headSession();
  try {
    await loginAsHead(session);
    await waitText(reason, session);
    assert((await roleText("region", "Pending reopen requests", session)).includes(reason));
  } finally {
    await close(session);
  }
}

async function reopenLimitsCancelAndRetry(): Promise<void> {
  await openReopenDialog();
  await assertReasonLengthLimit();
  await assertDirtyCancelAsksFirst();
  const reason = "E2E reopen transport retry ".padEnd(MAX_REOPEN_REASON_LENGTH, "x");
  await assertFailedSendKeepsReason(reason);
  await clickIn(REOPEN_DIALOG, SEND_REQUEST_LABEL);
  await waitText(REOPEN_SENT_MESSAGE);
  await waitClosed(REOPEN_DIALOG);
  await waitButton(REQUEST_REOPEN_LABEL, { present: false });
  assert.equal(refsByRole(await snapshot(), "button", REQUEST_REOPEN_LABEL).length, 0);
  await assertHeadSeesPendingReason(reason);
}

async function assertRequestSurvivesReload(): Promise<void> {
  await reload();
  await waitText("Submitted");
  await assertSubmitted();
  assert.equal(refsByRole(await snapshot(), "button", REQUEST_REOPEN_LABEL).length, 0);
}

async function reopenWithEmptyReason(): Promise<void> {
  await openReopenDialog();
  assert.equal(await inputValue(REOPEN_DIALOG, REASON_FIELD_LABEL), "");
  await command([
    "focus",
    await scopedRef(REOPEN_DIALOG, { role: "textbox", name: REASON_FIELD_LABEL }),
  ]);
  await command(["press", process.platform === "darwin" ? "Meta+Enter" : "Control+Enter"]);
  await waitText(REOPEN_SENT_MESSAGE);
  await waitClosed(REOPEN_DIALOG);
  await waitButton(REQUEST_REOPEN_LABEL, { present: false });
  await assertRequestSurvivesReload();
}

async function attemptDismissalWhileOffline(reason: string): Promise<void> {
  try {
    await setOffline(true);
    await clickIn(REOPEN_DIALOG, SEND_REQUEST_LABEL);
    await waitButton("Sending…", { busy: true });
    await assertPendingReopen(reason);
    await command(["press", "Escape"]);
    await assertPendingReopen(reason);
    await clickBackdrop(REOPEN_DIALOG.name);
    await assertPendingReopen(reason);
    await clickDisabledButton(namedScope(await snapshot(), REOPEN_DIALOG), "Sending…");
    await command(["press", "Control+Enter"]);
    await assertPendingReopen(reason);
  } finally {
    await setOffline(false);
  }
}

async function pendingReopenBlocksDismissalAndDuplicates(): Promise<void> {
  const reason = "E2E pending reopen request survives dismissal attempts";
  await openReopenDialog();
  await fillIn(REOPEN_DIALOG, REASON_FIELD_LABEL, reason);
  await command(["network", "requests"]);
  await command(["network", "requests", "--clear"]);
  await attemptDismissalWhileOffline(reason);
  await waitNotification(REOPEN_SENT_MESSAGE);
  await waitClosed(REOPEN_DIALOG);
  await waitButton(REQUEST_REOPEN_LABEL, { present: false });
  assert.equal(await postCount("leadForm.requestReopen"), 1);
  await assertRequestSurvivesReload();
  const session = headSession();
  try {
    await loginAsHead(session);
    await waitText(reason, session);
    assert((await reopenRow(reason, session)).snapshot.includes(reason));
  } finally {
    await close(session);
  }
}

export function registerReopenRequestsCases(): void {
  void test(
    "reopen reason limits, dirty cancel and failed request retain input",
    reopenLimitsCancelAndRetry,
  );
  void test("reopen supports an empty optional reason", reopenWithEmptyReason);
  void test(
    "pending reopen request preserves reason and blocks dismissal and duplicate writes",
    pendingReopenBlocksDismissalAndDuplicates,
  );
}
