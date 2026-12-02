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
  scopePredicate,
} from "./entry-controls.js";
import { reopenRow } from "./reopen-actions.js";
import {
  assertSubmitted,
  prepareSubmission,
  submitReport,
} from "./submission.js";

async function assertPendingReopen(reason: string): Promise<void> {
  const data = await snapshot();
  const dialog = namedScope(data, { role: "dialog", name: "Request reopen" });
  for (const [role, name] of [
    ["textbox", "Reason (optional)"],
    ["button", "Cancel"],
    ["button", "Sending…"],
  ] as const)
    disabledRef(dialog, role, name);
  assert.equal(
    await getAttr(oneRef(dialog, "button", "Sending…"), "aria-busy"),
    "true",
  );
  assert.equal(
    await inputValue(
      { role: "dialog", name: "Request reopen" },
      "Reason (optional)",
    ),
    reason,
  );
  assert.equal(scopeCount(data, "alertdialog"), 0);
  assert.equal(await postCount("leadForm.requestReopen"), 0);
}

export function registerReopenRequestsCases(): void {
  void test("reopen reason limits, dirty cancel and failed request retain input", async () => {
    await openLeadReport();
    await prepareSubmission();
    await submitReport();
    await findRole("button", "Request reopen", "click");
    const dialog = { role: "dialog", name: "Request reopen" };
    await fillIn(
      dialog,
      "Reason (optional)",
      "x".repeat(MAX_REOPEN_REASON_LENGTH + 1),
    );
    assert.equal(
      await getAttr(
        await scopedRef(dialog, "textbox", "Reason (optional)"),
        "aria-invalid",
      ),
      "true",
    );
    assert.equal(
      (
        await command([
          "is",
          "enabled",
          await scopedRef(dialog, "button", "Send request"),
        ])
      ).enabled,
      false,
    );
    assert.match(
      namedScope(await snapshot(), dialog).snapshot,
      /501 \/ 500 characters.*1 over the limit/,
    );
    await fillIn(
      dialog,
      "Reason (optional)",
      "r".repeat(MAX_REOPEN_REASON_LENGTH),
    );
    assert.equal(
      await getAttr(
        await scopedRef(dialog, "textbox", "Reason (optional)"),
        "aria-invalid",
      ),
      "false",
    );
    await clickIn(dialog, "Cancel");
    await clickIn(
      { role: "alertdialog", name: "Discard changes?" },
      "Keep editing",
    );
    assert.equal(
      await inputValue(dialog, "Reason (optional)"),
      "r".repeat(MAX_REOPEN_REASON_LENGTH),
    );
    await clickIn(dialog, "Cancel");
    await clickIn({ role: "alertdialog", name: "Discard changes?" }, "Discard");
    await waitClosed(dialog);
    await findRole("button", "Request reopen", "click");
    assert.equal(await inputValue(dialog, "Reason (optional)"), "");
    const reason = "E2E reopen transport retry ".padEnd(
      MAX_REOPEN_REASON_LENGTH,
      "x",
    );
    await fillIn(dialog, "Reason (optional)", reason);
    await command(["network", "route", REOPEN_ROUTE, "--abort"]);
    try {
      await clickIn(dialog, "Send request");
      await command([
        "wait",
        "--fn",
        `Array.from(document.getElementsByTagName('*')).some(element => ${scopePredicate(dialog)} && Array.from(element.getElementsByTagName('p')).some(message => message.getAttribute('role') === 'alert' && message.textContent.trim().length > 0))`,
      ]);
      assert.equal(await inputValue(dialog, "Reason (optional)"), reason);
      assert.equal(
        (
          await command([
            "is",
            "enabled",
            await scopedRef(dialog, "button", "Send request"),
          ])
        ).enabled,
        true,
      );
    } finally {
      await command(["network", "unroute", REOPEN_ROUTE]);
    }
    await clickIn(dialog, "Send request");
    await waitText("Reopen request sent to Head");
    await waitClosed(dialog);
    await waitButton("Request reopen", { present: false });
    assert.equal(
      refsByRole(await snapshot(), "button", "Request reopen").length,
      0,
    );
    const session = headSession();
    try {
      await loginAsHead(session);
      await waitText(reason, session);
      assert(
        (await roleText("region", "Pending reopen requests", session)).includes(
          reason,
        ),
      );
    } finally {
      await close(session);
    }
  });
  void test("reopen supports an empty optional reason", async () => {
    await openLeadReport();
    await prepareSubmission();
    await submitReport();
    await findRole("button", "Request reopen", "click");
    const dialog = { role: "dialog", name: "Request reopen" };
    assert.equal(await inputValue(dialog, "Reason (optional)"), "");
    await command([
      "focus",
      await scopedRef(dialog, "textbox", "Reason (optional)"),
    ]);
    await command([
      "press",
      process.platform === "darwin" ? "Meta+Enter" : "Control+Enter",
    ]);
    await waitText("Reopen request sent to Head");
    await waitClosed(dialog);
    await waitButton("Request reopen", { present: false });
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
    assert.equal(
      refsByRole(await snapshot(), "button", "Request reopen").length,
      0,
    );
  });
  void test("pending reopen request preserves reason and blocks dismissal and duplicate writes", async () => {
    const reason = "E2E pending reopen request survives dismissal attempts";
    const dialog = { role: "dialog", name: "Request reopen" };
    await openLeadReport();
    await prepareSubmission();
    await submitReport();
    await findRole("button", "Request reopen", "click");
    await fillIn(dialog, "Reason (optional)", reason);
    await command(["network", "requests"]);
    await command(["network", "requests", "--clear"]);
    try {
      await setOffline(true);
      await clickIn(dialog, "Send request");
      await waitButton("Sending…", { busy: true });
      await assertPendingReopen(reason);
      await command(["press", "Escape"]);
      await assertPendingReopen(reason);
      await clickBackdrop(dialog.name);
      await assertPendingReopen(reason);
      await clickDisabledButton(
        namedScope(await snapshot(), dialog),
        "Sending…",
      );
      await command(["press", "Control+Enter"]);
      await assertPendingReopen(reason);
    } finally {
      await setOffline(false);
    }
    await waitNotification("Reopen request sent to Head");
    await waitClosed(dialog);
    await waitButton("Request reopen", { present: false });
    assert.equal(await postCount("leadForm.requestReopen"), 1);
    await reload();
    await waitText("Submitted");
    await assertSubmitted();
    assert.equal(
      refsByRole(await snapshot(), "button", "Request reopen").length,
      0,
    );
    const session = headSession();
    try {
      await loginAsHead(session);
      await waitText(reason, session);
      assert((await reopenRow(reason, session)).snapshot.includes(reason));
    } finally {
      await close(session);
    }
  });
}
