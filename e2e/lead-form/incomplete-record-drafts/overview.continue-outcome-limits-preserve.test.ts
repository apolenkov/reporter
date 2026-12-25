import assert from "node:assert/strict";
import { test } from "node:test";

import { prepareE2eData } from "../../setup/lane/reset.js";
import { openLeadReport } from "../access.js";
import { command, fill, findRole, getAttr, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
  roleText,
  scopeCount,
  scopeSnapshot,
  waitClosed,
} from "../helpers.js";
import {
  ACTIVITY,
  assertRecordControlReachable,
  assertRecordSurfaceGeometry,
  assertStatus,
  cancelUpdate,
  clickRef,
  clickRole,
  continueToCanonicalEditor,
  ITEM_LIMIT_MESSAGE,
  itemAction,
  namedRef,
  openEditor,
  openRecord,
  RECORD_POPOVER,
  recordCount,
  REGISTER_NAME,
  weekBlock,
} from "../overview/overview.fixtures.js";
import {
  addInProgress,
  expandOpenWork,
  fillOutcomeBoundary,
  historyText,
  openWorkOutcome,
  openWorkRow,
  pressSaveShortcut,
  reloadOverview,
  value,
  writeCount,
} from "./overview.editing.fixtures.js";

registerE2eHooks();

void test("Continue outcome limits preserve a result and optional next step of 500 characters", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await continueToWriteStep();
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await clickRole("button", "Continue");
  const result = await fillOutcomeBoundary("This period's update", "E2E current outcome boundary ");
  const nextStep = await fillOutcomeBoundary("Next step (optional)", "E2E optional next boundary ");
  await pressSaveShortcut("This period's update");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await weekBlock("Next week", nextStep);
  const next = await weekBlock("Next week", nextStep);
  assert.ok(next.includes(nextStep));
  await assertStatus({ column: "Next week", text: nextStep }, "Planned");
  assert.equal(await recordCount(nextStep), 1);
  await command(["set", "viewport", "1280", "720"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-720");
  await assertRecordControlReachable("More details", "result-720");
  await assertRecordControlReachable("Cancel", "result-720");
  await clickRef(await namedRef("button", "Cancel", RECORD_POPOVER));
  await waitClosed(RECORD_POPOVER);
  await command(["set", "viewport", "1280", "600"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-600");
  await assertRecordControlReachable("More details", "result-600");
  await assertRecordControlReachable("Cancel", "result-600");
  await clickRef(await namedRef("button", "Cancel", RECORD_POPOVER));
  await waitClosed(RECORD_POPOVER);
  // The panel is about 276px tall, so at 320px it must scroll wherever the row sits.
  await command(["set", "viewport", "1280", "320"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-320", true);
  await assertRecordControlReachable("More details", "result-320");
  await assertRecordControlReachable("Cancel", "result-320");
  await continueToCanonicalEditor("This week");
  assert.equal(await value("Description *"), result);
  await cancelUpdate("This week");
  await waitClosed({
    role: "form",
    name: `This week update for ${ACTIVITY}`,
  });
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("Plan next outcome limit preserves a commitment of 500 characters", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await continueToWriteStep();
  await openWorkOutcome(OPEN_WORK_FIXTURE.planned, "Plan this work");
  await clickRole("button", "Plan next");
  const commitment = await fillOutcomeBoundary(
    "Next-period commitment",
    "E2E next outcome boundary ",
  );
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus({ column: "Next week", text: commitment }, "Planned");
  await openEditor("Next week", commitment);
  assert.equal(await value("Description *"), commitment);
  await cancelUpdate("Next week");
  await waitClosed({ role: "form", name: `Next week update for ${ACTIVITY}` });
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("Won't do outcome limit preserves a reason of 500 characters in history", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E cancellation boundary target";
  await addInProgress(text);
  await itemAction({ column: "This week", text }, "Resolve plan");
  await clickRole("button", "Won't do");
  const reason = await fillOutcomeBoundary(
    "Why won't this be done?",
    "E2E cancellation reason boundary ",
  );
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  assert.ok((await weekBlock("This week", text)).includes(`Won't do · ${reason}`));
  await findRole("DisclosureTriangle", "History · 1", { action: "click" });
  const cancelled = await weekBlock("This week", text);
  assert.ok(cancelled.includes(reason));
  assert.ok(cancelled.includes(`Marked Won't do by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("historical plan item limit retains input without changing saved work", async (context) => {
  await prepareE2eData("demo", context.signal, "section-item-limit");
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await continueToWriteStep();
  await expandOpenWork();
  const savedData = await roleText("region", "Status overview");
  const savedWork = await roleText("region", REGISTER_NAME);
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await clickRole("button", "Continue");
  const result = "E2E item limit keeps this historical result unsaved";
  const nextStep = "E2E item limit keeps this next commitment unsaved";
  await fill("This period's update", result);
  await fill("Next step (optional)", nextStep);
  const scope = { role: "form", name: "Resolve plan" };
  const before = await writeCount("leadForm.resolvePlan");
  for (const attempt of [1, 2]) {
    await clickRef(await namedRef("button", "Save outcome", scope));
    await waitText(ITEM_LIMIT_MESSAGE);
    await waitText("Save outcome");
    const form = scopeSnapshot(await snapshot(), scope.role, scope.name);
    const alert = scopeSnapshot(form, "alert");
    assert.equal(scopeCount(alert, "StaticText", ITEM_LIMIT_MESSAGE), 1);
    assert.equal(await value("This period's update"), result);
    assert.equal(await value("Next step (optional)"), nextStep);
    assert.equal(await writeCount("leadForm.resolvePlan"), before + attempt);
    assert.equal(await getAttr(await namedRef("button", "Save outcome", scope), "disabled"), null);
  }
  await clickRef(await namedRef("button", "Cancel", scope));
  await waitClosed(scope);
  await reloadOverview();
  await expandOpenWork();
  const reloaded = await roleText("region", "Status overview");
  assert.equal(reloaded, savedData);
  assert.ok(!reloaded.includes(result));
  assert.ok(!reloaded.includes(nextStep));
  assert.equal(await roleText("region", REGISTER_NAME), savedWork);
  assert.ok((await openWorkRow(OPEN_WORK_FIXTURE.continue)).snapshot.includes("Continue work"));
  assert.equal(await writeCount("leadForm.resolvePlan"), before + 2);
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});
