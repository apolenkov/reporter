import assert from "node:assert/strict";

import { command, refsByRole, reload, snapshot } from "../../browser.js";
import { continueToWriteStep, waitClosed, waitDraftSaved } from "../../helpers.js";
import { ADD_FORM, clickIn, RETRY_SAVE, statusName } from "./entry-controls.js";

const OK_STATUS = 200;

/** The live status stays in the DOM behind a modal editor, out of the accessibility tree. */
export async function waitBackgroundStatus(text: string): Promise<void> {
  await command([
    "wait",
    "--fn",
    `Array.from(document.querySelectorAll('[role="status"]')).some(element => element.textContent?.trim() === ${JSON.stringify(text)})`,
    "--timeout",
    "25000",
  ]);
}

/**
 * After connectivity returns, the paused save resumes. If that first attempt
 * raced the network coming back it fails and exposes Retry; click it once.
 */
export async function settleResumedSave(): Promise<void> {
  await command([
    "wait",
    "--fn",
    `Array.from(document.querySelectorAll('[role="status"]')).some(element => /^(?:All changes saved|Some changes are not saved)$/u.test(element.textContent?.trim() ?? ''))`,
    "--timeout",
    "25000",
  ]);
  const retries = refsByRole(await snapshot(), "button", RETRY_SAVE);
  const retry = retries.at(0);
  if (retry) await command(["click", retry]);
  await waitDraftSaved();
}

/** The modal editor hides the header Submit from the accessibility tree; it must stay unreachable. */
export async function assertModalSubmissionLocked(): Promise<void> {
  const state = await command([
    "eval",
    `(() => {
      const submits = document.querySelectorAll('[data-testid="lead-completion-submit"]');
      const submit = submits[0];
      return {
        submits: submits.length,
        locked: Boolean(submit) && (submit.matches(':disabled') || submit.getAttribute('aria-disabled') === 'true' || Boolean(submit.closest('[inert], [aria-hidden="true"]'))),
        modal: Boolean(document.querySelector('[role="dialog"][aria-modal="true"]')),
      };
    })()`,
  ]);
  assert.deepEqual(state.result, { submits: 1, locked: true, modal: true });
}

export async function reportActionsDisabled(): Promise<boolean> {
  const data = await command([
    "eval",
    `Array.from(document.getElementsByTagName('fieldset')).filter(element => element.getElementsByTagName('legend')[0]?.textContent?.trim() === 'Report actions').map(element => element.disabled)`,
  ]);
  assert(Array.isArray(data.result), "Invalid report-action fieldset result");
  assert.equal(data.result.length, 1, "Expected the Report actions fieldset");
  const disabled: unknown = data.result.at(0);
  assert(typeof disabled === "boolean", "Invalid report-action disabled state");
  return disabled;
}

export async function saveActivityUpdate(text: string): Promise<void> {
  await clickIn(ADD_FORM, "Save");
  await waitClosed(ADD_FORM);
  assert.equal(refsByRole(await snapshot(), "button", statusName(text)).length, 1);
}

export async function assertPersistedItem(text: string, session?: string): Promise<void> {
  const prefix = `Choose outcome: ${text}. Status: `;
  await reload(session);
  await continueToWriteStep(session);
  await command(
    [
      "wait",
      "--fn",
      `Array.from(document.getElementsByTagName('button')).some(element => (element.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(prefix)}))`,
    ],
    session,
  );
  assert.equal(refsByRole(await snapshot(session), "button", statusName(text)).length, 1);
}

export async function assertSavePost(session?: string): Promise<void> {
  const data = await command(["network", "requests", "--filter", "reports.saveDraft"], session);
  assert(Array.isArray(data.requests), "Invalid tracked request list");
  assert(
    data.requests.some(
      (request: unknown) =>
        typeof request === "object" &&
        request !== null &&
        "method" in request &&
        request.method === "POST" &&
        "status" in request &&
        request.status === OK_STATUS &&
        "url" in request &&
        typeof request.url === "string" &&
        request.url.includes("reports.saveDraft"),
    ),
    "Expected an acknowledged draft-save POST",
  );
}

export async function postCount(procedure: string): Promise<number> {
  const data = await command(["network", "requests", "--filter", procedure]);
  assert(Array.isArray(data.requests), "Invalid tracked request list");
  return data.requests.filter(
    (request: unknown) =>
      typeof request === "object" &&
      request !== null &&
      "method" in request &&
      request.method === "POST" &&
      "url" in request &&
      typeof request.url === "string" &&
      request.url.includes(procedure),
  ).length;
}
