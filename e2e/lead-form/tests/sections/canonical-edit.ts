import assert from "node:assert/strict";

import { fill, getAttr, refsByRole, snapshot } from "../../browser.js";
import { saveDraft, waitClosed } from "../../helpers.js";
import {
  addActivity,
  pressSaveShortcut,
  reloadOverview,
  value,
} from "../../incomplete-record-drafts/overview.editing.fixtures.js";
import {
  ACTIVITY,
  assertStatus,
  cancelUpdate,
  clickRole,
  namedRef,
  openEditor,
  type Week,
  weekBlock,
  weekGroup,
} from "../../overview/overview.fixtures.js";

const DESCRIPTION = "Description *";
const IN_PROGRESS = "In progress";

export async function saveCanonicalFormEdit(week: Week): Promise<void> {
  const text = `E2E canonical ${week} activity`;
  await addActivity(text, week);
  await openEditor(week, text);
  const updated = `${text} updated`;
  await fill(DESCRIPTION, updated);
  // A Next week plan carries no status: only This week has the status chips.
  if (week === "This week") await clickRole("button", IN_PROGRESS);
  await pressSaveShortcut(DESCRIPTION);
  await waitClosed({ role: "form", name: `${week} update for ${ACTIVITY}` });
  await saveDraft();
  await reloadOverview();
  await assertStoredItem(week, updated);
}

async function assertStoredItem(week: Week, updated: string): Promise<void> {
  const stored = await weekBlock(week, updated);
  // A Next week plan has no status icon: its status is read in the editor.
  const trigger = refsByRole(await weekGroup(week, updated), "button", `All statuses: ${updated}`);
  if (week === "This week") {
    await assertStatus({ column: week, text: updated, unplanned: true }, IN_PROGRESS);
    assert.equal(trigger.length, 1);
    assert.ok(trigger[0]);
    assert.equal(await getAttr(trigger[0], "aria-description"), "In progress · Unplanned");
  } else {
    assert.equal(trigger.length, 0);
    assert.ok(!stored.includes("Unplanned"));
  }
  assert.equal(stored.includes(`${updated}: Edit text, ${week}`), true);
  await openEditor(week, updated);
  assert.equal(await value(DESCRIPTION), updated);
  if (week === "This week")
    assert.equal(await getAttr(await namedRef("button", IN_PROGRESS), "aria-pressed"), "true");
  else assert.equal(refsByRole(await snapshot(), "button", IN_PROGRESS).length, 0);
  await cancelUpdate(week);
  await waitClosed({ role: "form", name: `${week} update for ${ACTIVITY}` });
}
