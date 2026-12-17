import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../access.js";
import { command, findRole, getAttr, refsByRole, reload, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  oneRef,
  roleText,
  saveDraft,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitClosed,
  waitDraftSaved,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import { saveActivityUpdate } from "./lifecycle/draft-persistence.js";
import { clickIn, startActivityUpdate } from "./lifecycle/entry-controls.js";
import { assertSubmitted, prepareSubmission, withTallViewport } from "./lifecycle/submission.js";

registerE2eHooks();

const GUIDED_NAV = { role: "navigation", name: "Weekly report steps" } as const;
const CARRY_STEP = { role: "region", name: "Carry from last week" } as const;
const PREVIEW_STEP = { role: "region", name: "Report preview before submission" } as const;
const CONFIRM_SUBMIT = /^Submit(?:, mark these On Track)?$/u;

void test("three-step guided flow carries, adds an entry, previews, and submits", async () => {
  const addedText = "E2E guided three-step entry";
  await openLeadReport();

  // Step 1: Carry from last week opens when prior open work exists.
  const step1 = await waitScope(CARRY_STEP);
  assert.equal(scopeCount(step1, GUIDED_NAV.role, GUIDED_NAV.name), 1);
  assert.equal(scopeCount(step1, "region", "Status overview"), 0);
  const step1Nav = scopeSnapshot(step1, GUIDED_NAV.role, GUIDED_NAV.name);
  assert.equal(
    await getAttr(oneRef(step1Nav, "button", /^1\. Carry from last week/u), "aria-current"),
    "step",
  );
  assert.ok(
    scopeSnapshot(step1, CARRY_STEP.role, CARRY_STEP.name).snapshot.includes(
      LEAD_FORM_FIXTURE.previousText,
    ),
  );

  // Carry the prior plan into This week and verify the carried summary.
  await command([
    "click",
    await scopedRef(CARRY_STEP, "checkbox", `Select to carry: ${LEAD_FORM_FIXTURE.previousText}`),
  ]);
  await command(["click", await scopedRef(CARRY_STEP, "button", "Carry to This week (1)")]);
  await command(["click", await scopedRef(CARRY_STEP, "button", "Confirm carry")]);
  await waitSnapshot(
    (data) =>
      scopeCount(data, "list", "Carried items in current draft") === 1 &&
      scopeSnapshot(data, "list", "Carried items in current draft").snapshot.includes(
        LEAD_FORM_FIXTURE.previousText,
      ),
    "Expected carried item in Step 1 carried summary",
  );
  await waitDraftSaved();

  // Step 2: Write & plan — add a new entry and resolve remaining blockers.
  await continueToWriteStep();
  const step2Nav = scopeSnapshot(await snapshot(), GUIDED_NAV.role, GUIDED_NAV.name);
  assert.equal(
    await getAttr(oneRef(step2Nav, "button", /^2\. Write & plan/u), "aria-current"),
    "step",
  );
  assert.ok(
    (await roleText("article", `Product ${LEAD_FORM_FIXTURE.productName}`)).includes(
      LEAD_FORM_FIXTURE.previousText,
    ),
  );
  await startActivityUpdate(addedText);
  await saveActivityUpdate(addedText);
  await saveDraft();
  await prepareSubmission();

  // Step 3: Preview & submit — verify read-only preview and confirm submission.
  await findRole("button", "Continue to Step 3: Preview & submit", "click");
  const step3 = await waitScope(PREVIEW_STEP);
  assert.equal(scopeCount(step3, "region", "Status overview"), 0);
  const step3Nav = scopeSnapshot(step3, GUIDED_NAV.role, GUIDED_NAV.name);
  assert.equal(
    await getAttr(oneRef(step3Nav, "button", /^3\. Preview & submit/u), "aria-current"),
    "step",
  );
  const previewText = await roleText(PREVIEW_STEP.role, PREVIEW_STEP.name);
  assert.ok(previewText.includes(LEAD_FORM_FIXTURE.previousText));
  assert.ok(previewText.includes(addedText));
  assert.equal(refsByRole(step3, "textbox", /^Add what happened — /u).length, 0);

  const confirmation = { role: "alertdialog", name: "Confirm submission" };
  await withTallViewport(async () => {
    await findRole("button", "Confirm and submit", "click");
    const contents = await roleText(confirmation.role, confirmation.name);
    assert.match(contents, /8\s*current week items/);
    assert.match(contents, /3\s*next week items/);
    assert.match(contents, /1\s*risk/);
    assert.match(contents, /2\s*decisions/);
    assert.match(contents, /Your report will be locked/);
    await clickIn(confirmation, CONFIRM_SUBMIT);
    await waitText("Report submitted");
    await waitClosed(confirmation);
  });

  // Post-submit state: read-only Status overview, no guided stepper.
  await waitText("Submitted");
  await assertSubmitted();
  const submitted = await snapshot();
  assert.equal(scopeCount(submitted, GUIDED_NAV.role, GUIDED_NAV.name), 0);
  assert.equal(scopeCount(submitted, "region", "Status overview"), 1);
  assert.equal(refsByRole(submitted, "button", "Request reopen").length, 1);
  const submittedOverview = await roleText("region", "Status overview");
  assert.ok(submittedOverview.includes(LEAD_FORM_FIXTURE.previousText));
  assert.ok(submittedOverview.includes(addedText));

  // State after reload stays submitted and read-only without the stepper.
  await reload();
  await waitScope({ role: "heading", name: "My Report" });
  await waitScope({ role: "region", name: "Status overview" });
  await waitText("Submitted");
  await assertSubmitted();
  const reloaded = await snapshot();
  assert.equal(scopeCount(reloaded, GUIDED_NAV.role, GUIDED_NAV.name), 0);
  assert.equal(refsByRole(reloaded, "button", "Request reopen").length, 1);
  const reloadedOverview = await roleText("region", "Status overview");
  assert.ok(reloadedOverview.includes(LEAD_FORM_FIXTURE.previousText));
  assert.ok(reloadedOverview.includes(addedText));
});
