// A Lead may save a risk or decision with its name alone: it survives a reload
// as the author's private unfinished draft and blocks submit by name until its
// details are written. Publication leaves it out and says how many records it
// leaves out (openspec: lead-incomplete-record-drafts).
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout } from "node:timers/promises";

import { withDemotedFixtureAuthor } from "../../setup/demoted-fixture-author.js";
import { loginAsHead, openLeadReport } from "../access.js";
import {
  command,
  findRole,
  getAttr,
  headSession,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  oneRef,
  roleText,
  scopedRef,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import { openReviewStep } from "../week-page.js";

registerE2eHooks();

const NAME = "E2E unfinished risk";
const INLINE_FORM = {
  role: "article",
  name: `Activity ${LEAD_FORM_FIXTURE.activityName}`,
} as const;
const PUBLISH_DIALOG = {
  role: "alertdialog",
  name: "Publish report?",
} as const;

async function saveUnfinishedRisk(): Promise<void> {
  await openLeadReport();
  await continueToWriteStep();
  // The inline form under the Activity unit's "+ Risk" opens in place with the
  // unit as parent.
  await command([
    "click",
    await scopedRef(
      { role: "article", name: `Activity ${LEAD_FORM_FIXTURE.activityName}` },
      { role: "button", name: "+ Risk" },
    ),
  ]);
  await command(["fill", await scopedRef(INLINE_FORM, { role: "textbox", name: "Risk" }), NAME]);
  // Impact and mitigation stay collapsed: only the name is needed to save.
  await findRole("button", "Save risk", { action: "click" });
  // Autosave acknowledges the write; the card then marks the saved record.
  await waitText("All changes saved");
  await waitText("Saved, unfinished");
}

void test("a risk saved with its name only survives reload and blocks submit by name", async () => {
  await saveUnfinishedRisk();

  await reload();
  await continueToWriteStep();
  await waitText(NAME);
  await waitText("Saved, unfinished");
  // The blockers sit in the collapsed "Before you submit" disclosure.
  await command(["click", "#overview-readiness > summary"]);
  await waitText(`Finish the risk "${NAME}"`);
  const data = await snapshot();
  assert.ok(data.snapshot.includes("unfinished"), "The saved risk is marked as unfinished");
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  const previewData = await snapshot();
  const submit = oneRef(previewData, "button", /^Submit(?: · \d+ to fix)?$/u);
  // Submit stays reachable on Step 3 (it focuses the blockers) but is aria-disabled.
  assert.equal(
    await getAttr(submit, "aria-disabled"),
    "true",
    "Submit stays disabled while a saved record is unfinished",
  );
});

void test("Head publication names the unfinished risk it leaves out and never shows its text", async () => {
  await saveUnfinishedRisk();

  const session = headSession();
  await loginAsHead(session);
  const reportPath = `/head/report/${LEAD_FORM_FIXTURE.reportId}`;
  await open(reportPath, session);
  await waitText("Publish", session);
  // The Head never reads another author's unfinished text.
  assert.ok(!(await snapshot(session)).snapshot.includes(NAME));

  await findRole("button", "Publish", { action: "click", session });
  await waitScope(PUBLISH_DIALOG, session);
  const confirmation = await roleText(PUBLISH_DIALOG.role, PUBLISH_DIALOG.name, session);
  assert.match(confirmation, /Not included in the published report: 1 unfinished risk\./u);
  assert.ok(!confirmation.includes(NAME));
  await command(
    ["click", await scopedRef(PUBLISH_DIALOG, { role: "button", name: "Publish anyway" }, session)],
    session,
  );
  await waitText("Period published and closed for edits", session);

  // Searching the published history finds no unfinished text, and says what
  // the searched reports leave out.
  await open("/reports", session);
  await command(["wait", 'input[name="search"]'], session);
  await command(["fill", 'input[name="search"]', "unfinished"], session);
  await waitText("Search leaves out 1 unfinished risk", session);
  assert.ok(!(await snapshot(session)).snapshot.includes(NAME));

  // The frozen report holds no trace of the unfinished text.
  await open(reportPath, session);
  await waitText("Reopen period", session);
  const published = await snapshot(session);
  assert.ok(!published.snapshot.includes(NAME));
  assert.equal(refsByRole(published, "button", "Publish").length, 0);
});

void test("History recovery clears an open private draft when the same page observes author demotion", async () => {
  await saveUnfinishedRisk();
  const session = headSession();
  await loginAsHead(session);
  await open(`/head/report/${LEAD_FORM_FIXTURE.reportId}`, session);
  await waitText("Publish", session);
  await findRole("button", "Publish", { action: "click", session });
  await waitScope(PUBLISH_DIALOG, session);
  await command(
    ["click", await scopedRef(PUBLISH_DIALOG, { role: "button", name: "Publish anyway" }, session)],
    session,
  );
  await waitText("Period published and closed for edits", session);

  // The author alone is told the draft was kept and can read it back.
  await open("/reports");
  const view = /^1 unfinished draft kept · View: /u;
  await waitSnapshot(
    (data) => refsByRole(data, "button", view).length === 1,
    "Expected the History card to name the kept unfinished draft",
  );
  await command(["click", oneRef(await snapshot(), "button", view)]);
  const dialog = { role: "dialog", name: "Unfinished drafts" } as const;
  await waitScope(dialog);
  assert.ok((await roleText(dialog.role, dialog.name)).includes(NAME));
  assert.equal(refsByRole(await snapshot(), "button", `Copy text (risk): ${NAME}`).length, 1);

  const documentBefore = await command(["eval", "performance.timeOrigin"]);
  await withDemotedFixtureAuthor(async () => {
    // auth.me is fresh for 30 seconds. A visibility refresh must update the
    // existing QueryClient; reloading would discard the stale cache by itself.
    await setTimeout(31_000);
    await command(["eval", "window.dispatchEvent(new Event('visibilitychange'))"]);
    await waitSnapshot(
      (data) => !data.snapshot.includes(NAME) && refsByRole(data, "button", view).length === 0,
      "Observed demotion must remove the mounted draft and its History discovery link",
    );
    assert.deepEqual(
      await command(["eval", "performance.timeOrigin"]),
      documentBefore,
      "Entitlement refresh must keep the same browser document",
    );
  });
});
