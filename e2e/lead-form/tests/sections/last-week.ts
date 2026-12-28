import assert from "node:assert/strict";

import { command, refsByRole, snapshot } from "../../browser.js";
import {
  continueToWriteStep,
  scopeCount,
  scopeSnapshots,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import {
  clickRef,
  namedRef,
  PREVIOUS_TEXT,
  PRODUCT,
  VERDICT_BUTTONS,
  type Week,
  weekGroups,
} from "../../overview/overview.fixtures.js";
import type { BrowserSnapshot } from "../../overview/snapshot-scope.js";
import { openCarryStep } from "../../week-page.js";

const PENDING = "Unfinished items from last week";
const DECIDED = "Decided works in current draft";

export function question(text: string): string {
  return `What about it? ${text}: What about it?`;
}

export async function lastWeek(): Promise<void> {
  if (scopeCount(await snapshot(), "region", "Review last week") === 0) await openCarryStep();
  await waitScope({ role: "region", name: "Review last week" });
}

function rows(data: BrowserSnapshot, name: string, text: string): BrowserSnapshot[] {
  return scopeSnapshots(data, "list", name)
    .flatMap((list) => scopeSnapshots(list, "listitem"))
    .filter((row) => row.snapshot.includes(text));
}

export async function pendingRow(text: string): Promise<BrowserSnapshot> {
  await lastWeek();
  const data = await waitScope({ role: "list", name: PENDING });
  const matches = rows(data, PENDING, text);
  assert.equal(matches.length, 1, `Expected one pending row for ${text}`);
  const row = matches[0];
  assert.ok(row);
  assert.equal(refsByRole(row, "checkbox", `Mark: ${text}`).length, 1);
  return row;
}

export async function answerMenu(text: string): Promise<BrowserSnapshot> {
  const row = await pendingRow(text);
  const buttons = refsByRole(row, "button", question(text));
  assert.equal(buttons.length, 1, `Answer control for ${text}`);
  const button = buttons[0];
  assert.ok(button);
  await clickRef(button);
  const data = await waitScope({ role: "menuitem", name: "Done" });
  assert.equal(scopeCount(data, "menuitem"), VERDICT_BUTTONS.length);
  for (const verdict of VERDICT_BUTTONS)
    assert.equal(scopeCount(data, "menuitem", verdict), 1, verdict);
  return data;
}

export async function chooseVerdict(text: string, name: string): Promise<void> {
  await answerMenu(text);
  await clickRef(await namedRef("menuitem", name));
}

export async function waitAnswer(text: string): Promise<void> {
  await lastWeek();
  await waitSnapshot(
    (data) => rows(data, PENDING, text).length === 0 && rows(data, DECIDED, text).length === 1,
    `Expected ${text} to move from the pending list to this week's draft`,
  );
}

export async function assertDecided(column: Week): Promise<void> {
  await waitAnswer(PREVIOUS_TEXT);
  await continueToWriteStep();
  await waitSnapshot(
    (data) => weekGroups(data, { column, text: PREVIOUS_TEXT, parent: PRODUCT }).length === 1,
    `Expected the verdict answer in ${column}: ${PREVIOUS_TEXT}`,
  );
}

const pending = { role: "list", name: PENDING };

export async function waitVerdictReason(label: string): Promise<void> {
  const name = `${label} reason — ${PREVIOUS_TEXT}`;
  await waitSnapshot(
    (data) =>
      rows(data, PENDING, PREVIOUS_TEXT).some(
        (row) => refsByRole(row, "textbox", name).length === 1,
      ),
    `Expected the ${label} reason field`,
  );
}

export async function saveReason(): Promise<void> {
  await clickRef(await namedRef("button", "Save", pending));
}

export async function fillVerdictReason(label: string, reason: string): Promise<void> {
  await waitVerdictReason(label);
  const ref = await namedRef("textbox", `${label} reason — ${PREVIOUS_TEXT}`, pending);
  await command(["fill", ref, reason]);
  await saveReason();
}
