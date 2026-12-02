import assert from "node:assert/strict";

import { loginAsHead } from "../../access.js";
import {
  type BrowserSnapshot,
  close,
  command,
  fill,
  findRole,
  headSession,
  refsByRole,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  LEAD_FORM_FIXTURE,
  oneRef,
  waitButton,
  waitClosed,
} from "../../helpers.js";
import { scopeSnapshots } from "../../snapshot-scope.js";
import { clickIn, fillIn, namedScope } from "./entry-controls.js";

export function headLeadRow(data: BrowserSnapshot): BrowserSnapshot {
  const summary = namedScope(data, { role: "region", name: "Period Summary" });
  const rows = scopeSnapshots(summary, "listitem").filter((block) =>
    block.snapshot.includes(LEAD_FORM_FIXTURE.leadDisplayName),
  );
  assert.equal(rows.length, 1, "Expected the owning Lead in the Head queue");
  const row = rows.at(0);
  assert(row);
  return row;
}

export async function reopenRow(
  reason: string,
  session: string,
): Promise<BrowserSnapshot> {
  const queue = namedScope(await snapshot(session), {
    role: "region",
    name: "Pending reopen requests",
  });
  const rows = scopeSnapshots(queue, "listitem").filter((block) =>
    block.snapshot.includes(reason),
  );
  assert.equal(
    rows.length,
    1,
    "Expected exactly the request created in this test",
  );
  const row = rows.at(0);
  assert(row);
  return row;
}

export async function respondToReopen(
  reason: string,
  decision: "Approve" | "Reject",
): Promise<void> {
  const session = headSession();
  try {
    await loginAsHead(session);
    await waitText(reason, session);
    await command(
      ["click", oneRef(await reopenRow(reason, session), "button", "Respond")],
      session,
    );
    await fill(
      "Comment (optional, up to 500 characters)",
      `E2E ${decision.toLowerCase()} response`,
      session,
    );
    await findRole("button", "Cancel", "click", { session });
    await command(
      ["click", oneRef(await reopenRow(reason, session), "button", "Respond")],
      session,
    );
    await fill(
      "Comment (optional, up to 500 characters)",
      `E2E ${decision.toLowerCase()} response`,
      session,
    );
    await findRole("button", decision, "click", { session });
    await command(
      [
        "wait",
        "--fn",
        `!document.body.textContent.includes(${JSON.stringify(reason)})`,
      ],
      session,
    );
    assert.equal(
      scopeSnapshots(await snapshot(session), "listitem").filter((block) =>
        block.snapshot.includes(reason),
      ).length,
      0,
    );
  } finally {
    await close(session);
  }
}

export async function sendReopen(reason: string): Promise<void> {
  await findRole("button", "Request reopen", "click");
  const dialog = { role: "dialog", name: "Request reopen" };
  await fillIn(dialog, "Reason (optional)", reason);
  await clickIn(dialog, "Send request");
  await waitText("Reopen request sent to Head");
  await waitClosed(dialog);
  await waitButton("Request reopen", { present: false });
  assert.equal(
    refsByRole(await snapshot(), "button", "Request reopen").length,
    0,
  );
}
