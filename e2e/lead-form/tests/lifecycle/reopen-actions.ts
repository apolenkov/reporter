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
import { LEAD_FORM_FIXTURE, oneRef, waitButton, waitClosed } from "../../helpers.js";
import { scopeSnapshots } from "../../overview/snapshot-scope.js";
import { clickIn, fillIn, namedScope, REQUEST_REOPEN_LABEL, type Scope } from "./entry-controls.js";

function queueItems(data: BrowserSnapshot): readonly BrowserSnapshot[] {
  return scopeSnapshots(namedScope(data, { role: "region", name: "Review queue" }), "listitem");
}

const holdsLead = (block: BrowserSnapshot): boolean =>
  block.snapshot.includes(LEAD_FORM_FIXTURE.leadDisplayName);

/** The heading above the lead's row: it says whether the report is sent, reviewed or in progress. */
export function headLeadGroup(data: BrowserSnapshot): string {
  const items = queueItems(data);
  const row = items.findIndex(holdsLead);
  assert.notEqual(row, -1, "Expected the owning Lead in the Head queue");
  const heading = items.slice(0, row).findLast((block) => block.snapshot.includes("heading "));
  return heading?.snapshot ?? "";
}

export function headLeadRow(data: BrowserSnapshot): BrowserSnapshot {
  const rows = queueItems(data).filter(holdsLead);
  assert.equal(rows.length, 1, "Expected the owning Lead in the Head queue");
  const row = rows.at(0);
  assert(row);
  return row;
}

// The server page shows the queue before it takes presses.
async function waitHeadControls(session: string): Promise<void> {
  await command(
    ["wait", "--fn", "document.querySelector('.page-controls:enabled') !== null"],
    session,
  );
}

async function pressReporterAction(session: string, action: string): Promise<void> {
  const reporter = LEAD_FORM_FIXTURE.leadDisplayName;
  const press = async (name: string) =>
    command(["click", oneRef(headLeadRow(await snapshot(session)), "button", name)], session);
  await loginAsHead(session);
  await waitText("Review queue", session);
  await waitHeadControls(session);
  await press(`Details for ${reporter}`);
  await waitButton(action, { session });
  await press(action);
}

export async function openRevokeSubmission(session: string): Promise<Scope> {
  await pressReporterAction(session, `Revoke ${LEAD_FORM_FIXTURE.leadDisplayName}'s submission`);
  return { role: "alertdialog", name: "Revoke submission?" };
}

export async function openRequestChanges(session: string): Promise<Scope> {
  const requestChanges = `Request changes from ${LEAD_FORM_FIXTURE.leadDisplayName}`;
  await pressReporterAction(session, requestChanges);
  return { role: "dialog", name: requestChanges };
}

export async function reopenRow(reason: string, session: string): Promise<BrowserSnapshot> {
  const queue = namedScope(await snapshot(session), {
    role: "region",
    name: "Pending reopen requests",
  });
  const rows = scopeSnapshots(queue, "listitem").filter((block) => block.snapshot.includes(reason));
  assert.equal(rows.length, 1, "Expected exactly the request created in this test");
  const row = rows.at(0);
  assert(row);
  return row;
}

async function openReopenResponse(
  reason: string,
  decision: "Approve" | "Reject",
  session: string,
): Promise<void> {
  await command(["click", oneRef(await reopenRow(reason, session), "button", "Respond")], session);
  await fill(
    "Comment (optional, up to 500 characters)",
    `E2E ${decision.toLowerCase()} response`,
    session,
  );
}

export async function respondToReopen(
  reason: string,
  decision: "Approve" | "Reject",
): Promise<void> {
  const session = headSession();
  try {
    await loginAsHead(session);
    await waitText(reason, session);
    await waitHeadControls(session);
    await openReopenResponse(reason, decision, session);
    await findRole("button", "Cancel", { action: "click", session });
    await openReopenResponse(reason, decision, session);
    await findRole("button", decision, { action: "click", session });
    await command(
      ["wait", "--fn", `!document.body.innerText.includes(${JSON.stringify(reason)})`],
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
  await findRole("button", REQUEST_REOPEN_LABEL, { action: "click" });
  const dialog = { role: "dialog", name: REQUEST_REOPEN_LABEL };
  await fillIn(dialog, "Reason (optional)", reason);
  await clickIn(dialog, "Send request");
  await waitText("Reopen request sent to Head");
  await waitClosed(dialog);
  await waitButton(REQUEST_REOPEN_LABEL, { present: false });
  assert.equal(refsByRole(await snapshot(), "button", REQUEST_REOPEN_LABEL).length, 0);
}
