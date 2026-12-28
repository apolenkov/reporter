import assert from "node:assert/strict";

import { openLeadReport } from "../../access.js";
import { type BrowserSnapshot, command, refsByRole } from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitClosed,
} from "../../helpers.js";
import { scopeSnapshots } from "../../overview/snapshot-scope.js";
import { assertPersistedItem, assertSavePost } from "./draft-persistence.js";
import { clickIn, openItemEditor, type Scope } from "./entry-controls.js";

export function previousMarketingPlan(data: BrowserSnapshot): BrowserSnapshot {
  const product = scopeSnapshot(data, "article", `Product ${LEAD_FORM_FIXTURE.productName}`);
  // A carried plan sits in its work item's This week cell until answered.
  const matches = scopeSnapshots(
    product,
    "group",
    `Planned last week: ${LEAD_FORM_FIXTURE.previousText}`,
  );
  assert.equal(matches.length, 1, "Expected the owning prior-plan lineage");
  const previous = matches.at(0);
  assert(previous);
  return previous;
}

function snapshotNodeName(data: BrowserSnapshot): string {
  const match = /^\s*- \S+ ("(?:\\.|[^"\\])*")/u.exec(data.snapshot);
  assert(match?.[1], "Expected a named accessibility node");
  const name: unknown = JSON.parse(match[1]);
  assert(typeof name === "string", "Expected an accessibility name");
  return name;
}

export function previousPlanData(previous: BrowserSnapshot): { period: string; values: string[] } {
  let content = previous.snapshot;
  for (const button of scopeSnapshots(previous, "button")) {
    content = content.replaceAll(button.snapshot, "");
  }
  return {
    period: snapshotNodeName(previous),
    values: scopeSnapshots({ snapshot: content, refs: {} }, "StaticText").map(snapshotNodeName),
  };
}

export function assertPreviousControls(previous: BrowserSnapshot, canPlan: boolean): void {
  // The prior occurrence stays read-only: it has no status control of its own,
  // and the answer group (one button per outcome) only exists while writes are open.
  assert.equal(
    refsByRole(previous, "button", /^(?:All statuses: |Mark done: |Choose outcome: )/).length,
    0,
  );
  assert.equal(
    scopeCount(previous, "group", `What about it? ${LEAD_FORM_FIXTURE.previousText}`),
    canPlan ? 1 : 0,
  );
  for (const answer of [
    "Done",
    "Continue this week",
    "Move to next week",
    "Paused…",
    "Won’t do…",
  ]) {
    assert.equal(refsByRole(previous, "button", answer).length, canPlan ? 1 : 0, answer);
  }
}

export async function saveConcurrentLeadUpdate(
  form: Scope,
  text: string,
  session: string,
): Promise<void> {
  await openLeadReport("overview", session);
  await continueToWriteStep(session);
  await command(["network", "requests"], session);
  await openItemEditor(LEAD_FORM_FIXTURE.currentText, session);
  await command(
    ["fill", await scopedRef(form, "textbox", { name: "Description *", session }), text],
    session,
  );
  await clickIn(form, "Save", session);
  await waitClosed(form, session);
  await assertSavePost(session);
  await assertPersistedItem(text, session);
}

const CONFLICT_STATUS = 409;

export async function assertConflictingSave(): Promise<void> {
  const data = await command(["network", "requests", "--filter", "reports.saveDraft"]);
  assert(Array.isArray(data.requests), "Invalid tracked request list");
  const rejected: unknown[] = data.requests.filter(
    (request: unknown) =>
      typeof request === "object" &&
      request !== null &&
      "method" in request &&
      request.method === "POST" &&
      "status" in request &&
      request.status === CONFLICT_STATUS,
  );
  assert.equal(rejected.length, 1, "Expected one stale draft-write conflict");
  const request = rejected.at(0);
  assert(typeof request === "object" && request !== null);
  assert("requestId" in request && typeof request.requestId === "string");
  const detail = await command(["network", "request", request.requestId]);
  assert(typeof detail.responseBody === "string");
  assert.match(detail.responseBody, /"code"\s*:\s*"CONFLICT"/);
}
