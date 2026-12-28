import assert from "node:assert/strict";
import { test } from "node:test";

import { shortItemLabel } from "../../../apps/web/src/shared/lib/format/short-label.js";
import { openLeadReport } from "../access.js";
import { command, fill, findRole, getAttr, refsByRole, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { centerControl } from "../focus.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitSnapshot,
} from "../helpers.js";
import {
  addInProgress,
  assertNotInRegister,
  CARRIED_MARKER,
  CARRIED_STATUS,
  historyText,
  openWorkOutcome,
  RECOVERY_CASES,
  reloadOverview,
  saveUpdate,
  selectedParent,
  stageChecked,
  value,
  waitPlanFailure,
  writeCount,
} from "../incomplete-record-drafts/overview.editing.fixtures.js";
import {
  assertDecided,
  chooseVerdict,
  fillVerdictReason,
  pendingRow,
  question,
  saveReason,
  waitVerdictReason,
} from "../tests/sections/last-week.js";
import {
  assertStatus,
  cancelUpdate,
  clickRef,
  clickRole,
  closeRecordWindow,
  itemAction,
  namedBlock,
  namedRef,
  openEditor,
  openRecord,
  PREVIOUS_TEXT,
  PRODUCT,
  RECORD_WINDOW,
  recordCount,
  REGISTER_NAME,
  statusButtonCount,
  statusButtonName,
  TERMINAL_SUMMARY,
  weekBlock,
  weekControl,
  weekGroup,
  weekGroups,
} from "./overview.fixtures.js";

registerE2eHooks();

void test("Previously planned Paused verdict needs a reason and writes the selected week as paused", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const reason = "E2E verdict pause reason";
  await chooseVerdict(PREVIOUS_TEXT, "Paused…");
  await waitVerdictReason("Paused…");
  const before = await writeCount("leadForm.resolvePlan");
  await saveReason();
  await waitText("Write a reason, at least one line.");
  assert.equal(await writeCount("leadForm.resolvePlan"), before);
  await fillVerdictReason("Paused…", reason);
  await assertDecided("This week");
  await assertStatus({ column: "This week", text: PREVIOUS_TEXT, parent: PRODUCT }, "Paused");
  await saveDraft();
  await reloadOverview();
  await assertDecided("This week");
  await assertStatus({ column: "This week", text: PREVIOUS_TEXT, parent: PRODUCT }, "Paused");
  await openEditor("This week", PREVIOUS_TEXT, PRODUCT);
  assert.equal(await value("Pause reason *"), reason);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("Previously planned Won't do verdict keeps its reason and leaves the prior week unchanged", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const reason = "E2E verdict won't do reason";
  await chooseVerdict(PREVIOUS_TEXT, "Won’t do…");
  await fillVerdictReason("Won’t do…", reason);
  await assertDecided("This week");
  await reloadOverview();
  await assertDecided("This week");
  assert.ok((await namedBlock("article", `Product ${PRODUCT}`)).includes(`Won't do · ${reason}`));
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("earlier open work shares the plan list, only closed work is collapsed", async () => {
  await openLeadReport();
  for (const [text] of RECOVERY_CASES) {
    const row = await pendingRow(text);
    assert.equal(refsByRole(row, "button", question(text)).length, 1, text);
  }
  const observed = await snapshot();
  assert.equal(scopeCount(observed, "list", "Unfinished items from last week"), 1);
  const collapsed = scopeSnapshot(observed, "region", REGISTER_NAME);
  assert.equal(scopeCount(collapsed, "DisclosureTriangle", TERMINAL_SUMMARY), 1);
  assert.equal(scopeCount(collapsed, "listitem"), 0);
  assert.equal(scopeCount(observed, "heading", REGISTER_NAME), 0);
  for (const [text] of RECOVERY_CASES) assert.ok(!collapsed.snapshot.includes(text), text);
});

void test("Previous verdict then an explicit edit replans active work without changing its plan", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const text = LEAD_FORM_FIXTURE.previousText;
  // The verdict rail replaced the replan icon: Continue creates the active
  // occurrence, which the lead then rewrites through the canonical editor.
  await chooseVerdict(PREVIOUS_TEXT, "Continue this week");
  await assertDecided("This week");
  await openEditor("This week", text, PRODUCT);
  await fill("Description *", "E2E explicitly replanned prior work");
  await saveUpdate("This week", PRODUCT);
  await reloadOverview();
  // The answered plan leaves its row: the rewritten record stands in This week
  // with its continuation audit, and the prior commitment itself is not edited.
  await findRole("DisclosureTriangle", "History · 1", { action: "click" });
  const replanned = await weekBlock("This week", "E2E explicitly replanned prior work", PRODUCT);
  assert.ok(replanned.includes(`Continued by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.equal(
    weekGroups(await snapshot(), { column: "Planned last week", text, parent: PRODUCT }).length,
    0,
  );
  assert.equal(
    refsByRole(await snapshot(), "button", `Plan this work: ${shortItemLabel(text)}`).length,
    0,
  );
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("carried work confirms through the status icon without duplicate continuation", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  const text = LEAD_FORM_FIXTURE.carriedText;
  await assertStatus(
    { column: "Next week", text: LEAD_FORM_FIXTURE.explicitNextText, parent },
    "Planned",
  );
  assert.ok((await weekBlock("This week", text, parent)).includes(CARRIED_MARKER));
  // Choosing the status the carried item already shows is the confirmation.
  await clickRef(
    await weekControl({ column: "This week", text, parent }, "button", CARRIED_STATUS),
  );
  await clickRole("menuitem", "In progress");
  await waitSnapshot(
    (data) =>
      weekGroups(data, { column: "This week", text, parent }).every(
        (group) => !group.snapshot.includes(CARRIED_MARKER),
      ),
    "Expected the carried marker to clear",
  );
  await saveDraft();
  await reloadOverview();
  // The seed marks this work as carried over without a stable match in the prior plan.
  await assertStatus({ column: "This week", text, parent, unplanned: true }, "In progress");
  assert.ok(!(await weekBlock("This week", text, parent)).includes(CARRIED_MARKER));
  assert.equal(await statusButtonCount(text), 1);
  await assertStatus(
    { column: "Next week", text: LEAD_FORM_FIXTURE.explicitNextText, parent },
    "Planned",
  );
  assert.equal(await recordCount(LEAD_FORM_FIXTURE.explicitNextText), 1);
});

void test("carried work still confirms when its editor is saved", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  const text = LEAD_FORM_FIXTURE.carriedText;
  await openEditor("This week", text, parent);
  await saveUpdate("This week", parent);
  await reloadOverview();
  assert.ok(!(await weekBlock("This week", text, parent)).includes(CARRIED_MARKER));
  assert.equal(await statusButtonCount(text), 1);
});

// A saved next step confirms the entered plan in place, while a derived next
// step stays with its item and refuses the move (lead-overview-week-moves).
void test("a saved next step confirms in place and only the derived next step refuses a week move", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  await openEditor("This week", LEAD_FORM_FIXTURE.carriedText, parent);
  await saveUpdate("This week", parent);
  await openRecord("This week", LEAD_FORM_FIXTURE.carriedText, parent);
  const confirmMove = await namedRef("button", "Move to next week", RECORD_WINDOW);
  assert.notEqual(await getAttr(confirmMove, "aria-disabled"), "true");
  await centerControl(confirmMove);
  await command(["click", confirmMove]);
  await waitText("Already planned for next week");
  await closeRecordWindow();
  await saveDraft();
  await openRecord("Next week", LEAD_FORM_FIXTURE.explicitNextText, parent);
  const move = await namedRef("button", "Move to this week", RECORD_WINDOW);
  assert.equal(await getAttr(move, "aria-disabled"), "true");
  // Wait for the previous notification to leave the real pointer target.
  await centerControl(move);
  await command(["click", move]);
  await waitText("A next step stays with its item.");
  await closeRecordWindow();
  await reloadOverview();
  await weekBlock("This week", LEAD_FORM_FIXTURE.carriedText, parent);
  await weekBlock("Next week", LEAD_FORM_FIXTURE.explicitNextText, parent);
  assert.equal(await recordCount(LEAD_FORM_FIXTURE.explicitNextText), 1);
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("own reviewer record feedback opens from the item's comment control", async () => {
  // lead-item-comment-access: the comment control reveals the record's
  // authorized comments; the Lead's own item may be replied to.
  await openLeadReport();
  await continueToWriteStep();
  const text = LEAD_FORM_FIXTURE.currentText;
  const row = await weekBlock("This week", text, PRODUCT);
  assert.ok(!row.includes(LEAD_FORM_FIXTURE.ownReviewComment));
  const toggle = await weekControl(
    { column: "This week", text, parent: PRODUCT },
    "button",
    `1 comment: ${text}`,
  );
  await clickRef(toggle);
  await waitText(LEAD_FORM_FIXTURE.ownReviewComment);
  assert.equal(await getAttr(toggle, "aria-expanded"), "true");
  assert.ok(
    (await snapshot()).snapshot.includes(LEAD_FORM_FIXTURE.ownReviewComment),
    "Expected the reviewer comment in the discussion",
  );
});

void test("Parent and stages retains pending outcome details and saves the chosen product", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await continueToWriteStep();
  const before = await writeCount();
  await openWorkOutcome(OPEN_WORK_FIXTURE.completed, "Reopen in this report");
  await clickRole("button", "Continue");
  await waitText("Parent and stages");
  const initial = scopeSnapshot(await snapshot(), "form", "Resolve plan");
  assert.equal(refsByRole(initial, "combobox", "Parent").length, 0);
  const result = "E2E recovered work with retained outcome details";
  const nextStep = "E2E optional next commitment from the outcome composer";
  await fill("This period's update", result);
  await fill("Next step (optional)", nextStep);
  await findRole("DisclosureTriangle", "Parent and stages", { action: "click" });
  await command(["select", await namedRef("combobox", "Parent"), PRODUCT]);
  await waitText("Stage");
  await clickRole("checkbox", "Development");
  assert.equal(await stageChecked("Development"), true);
  const chosenParent = await selectedParent();
  assert.match(chosenParent, /^product:/u);
  await findRole("DisclosureTriangle", "Parent and stages", { action: "click" });
  const closed = scopeSnapshot(await snapshot(), "form", "Resolve plan");
  assert.equal(refsByRole(closed, "checkbox", "Development").length, 0);
  assert.equal(refsByRole(closed, "combobox", "Parent").length, 0);
  assert.equal(await value("This period's update"), result);
  assert.equal(await value("Next step (optional)"), nextStep);
  await findRole("DisclosureTriangle", "Parent and stages", { action: "click" });
  await waitText("Stage");
  assert.equal(await stageChecked("Development"), true);
  assert.equal(await selectedParent(), chosenParent);
  assert.equal(await value("This period's update"), result);
  assert.equal(await value("Next step (optional)"), nextStep);
  assert.equal(await writeCount(), before);
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  const active = await weekBlock("This week", result, PRODUCT);
  assert.ok(active.includes("Development"));
  await assertStatus({ column: "This week", text: result, parent: PRODUCT }, "In progress");
  await assertStatus({ column: "Next week", text: nextStep, parent: PRODUCT }, "Planned");
  assert.equal(await recordCount(nextStep), 1);
  await openEditor("This week", result, PRODUCT);
  assert.equal(await getAttr(await namedRef("button", "Development"), "aria-pressed"), "true");
  assert.equal(await value("Description *"), result);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  await assertNotInRegister(OPEN_WORK_FIXTURE.completed);
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("outcome and restore failures retain inputs and retry with audit", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E outcome transport retries preserve lineage";
  const reason = "E2E cancellation input retained after a transport failure";
  await addInProgress(text);
  await itemAction({ column: "This week", text }, "Resolve plan");
  await clickRole("button", "Won't do");
  await fill("Why won't this be done?", reason);
  const resolveRoute = "**/trpc/*leadForm.resolvePlan*";
  await command(["network", "route", resolveRoute, "--abort"]);
  try {
    await clickRole("button", "Save outcome");
    assert.ok((await waitPlanFailure("Resolve plan")).includes(text));
    assert.equal(await value("Why won't this be done?"), reason);
    // The open Resolve plan form sits inside the week lane beside the item
    // preview; inspect the item's own preview group for any recorded outcome.
    const lane = await weekGroup("This week", text);
    const previews = scopeSnapshots(lane, "group", "").filter((group) =>
      group.snapshot.includes(text),
    );
    assert.equal(previews.length, 1);
    const unresolved = previews[0]?.snapshot ?? "";
    // While the failed request is open, the item's status stays visible but locked.
    assert.equal(
      scopeCount(lane, "image", `Choose outcome: ${text}. Status: In progress · Unplanned`),
      1,
      unresolved,
    );
    assert.equal(refsByRole(lane, "button", statusButtonName(text)).length, 0);
    assert.equal(refsByRole(lane, "button", `Mark done: ${text}`).length, 0);
    assert.ok(!unresolved.includes("Won't do"));
    assert.doesNotMatch(unresolved, /DisclosureTriangle "History/u);
  } finally {
    await command(["network", "unroute", resolveRoute]);
  }
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  assert.ok((await weekBlock("This week", text)).includes(`Won't do · ${reason}`));
  const restoreRoute = "**/trpc/*leadForm.restorePlan*";
  await command(["network", "route", restoreRoute, "--abort"]);
  try {
    await clickRef(await weekControl({ column: "This week", text }, "button", "Restore"));
    const retained = await waitPlanFailure("Restore plan");
    assert.ok(retained.includes(text));
    assert.ok(retained.includes("The audit history is retained."));
    assert.ok((await weekBlock("This week", text)).includes(`Won't do · ${reason}`));
    assert.equal(scopeCount(await snapshot(), "DisclosureTriangle", "History · 1"), 1);
  } finally {
    await command(["network", "unroute", restoreRoute]);
  }
  await clickRole("button", "Restore plan");
  await waitText("Plan restored");
  await waitClosed({ role: "form", name: "Restore plan" });
  await reloadOverview();
  assert.equal(await statusButtonCount(text), 1);
  await findRole("DisclosureTriangle", "History · 2", { action: "click" });
  const restored = await weekBlock("This week", text);
  assert.ok(restored.includes(`Marked Won't do by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.ok(restored.includes(reason));
  assert.ok(restored.includes(`Restored plan by ${LEAD_FORM_FIXTURE.leadName}`));
  await assertStatus({ column: "This week", text, unplanned: true }, "In progress");
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});
