import assert from "node:assert/strict";
import test from "node:test";

import { SEED_HISTORY_REPORTS } from "../../../prisma/seeds/support/seed-periods/seed-periods.js";
import { OPEN_WORK_FIXTURE } from "../../setup/fixture-data.js";
import {
  prepareRetainedCopySource,
  readRetainedCopyState,
  RETAINED_COPY_FIXTURE,
} from "../../setup/lane/retained-copy.js";
import { openLeadReport } from "../access.js";
import { command, findRole, getAttr, refsByRole, reload, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  oneRef,
  scopedRef,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import { openWeekMore } from "../week-page.js";

registerE2eHooks();
const SAVE_ROUTE = "**/trpc/*reports.saveDraft*";

type RetainedKind = "risk" | "decision";
type RetainedTarget = Awaited<ReturnType<typeof readRetainedCopyState>>["target"];
type CopiedRecord = RetainedTarget["risks"][number] | RetainedTarget["decisions"][number];

async function clickMatching(role: string, name: RegExp): Promise<void> {
  const observed = await waitSnapshot(
    (data) => refsByRole(data, role, name).length === 1,
    `Expected one ${role} matching ${name.source}`,
  );
  const ref = refsByRole(observed, role, name)[0];
  assert(ref);
  await command(["click", ref]);
}

async function openRetainedCopy(kind: RetainedKind, text: string): Promise<void> {
  // The week page has no breadcrumb: the main menu leads to History, on a phone behind its button.
  if (refsByRole(await snapshot(), "link", "History").length === 0) {
    await clickMatching("button", /^Open navigation menu$/u);
  }
  await clickMatching("link", /^History$/u);
  await clickMatching("checkbox", /^Show archived reports/);
  await clickMatching("button", /^2 unfinished drafts kept · View: /);
  await waitScope({ role: "dialog", name: "Unfinished drafts" });
  await findRole("link", `Copy to current report (${kind}): ${text}`, { action: "click" });
  await waitScope({ role: "heading", name: `Copy retained ${kind}` });
  const reportPath = `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`;
  // The canonical report route may still be resolving when the heading shows.
  await command(["wait", "--fn", `location.pathname === ${JSON.stringify(reportPath)}`]);
  // The canonical route refetches the source before offering current targets.
  const target = `activity:${RETAINED_COPY_FIXTURE.activityId}`;
  await command([
    "wait",
    "--fn",
    `Array.from(document.querySelectorAll('select[name="retained-copy-context"] option')).some(option => option.value === ${JSON.stringify(target)})`,
  ]);
  const ready = await waitScope({ role: "combobox", name: "Add to" });
  const context = oneRef(ready, "combobox", "Add to");
  await command(["select", context, target]);
  await findRole("button", `Review copied ${kind}`, { action: "click" });
  await waitScope({
    role: "form",
    name: `Add ${kind} to ${LEAD_FORM_FIXTURE.activityName}`,
  });
  await command(["wait", "--fn", "!new URL(location.href).searchParams.has('copyStableId')"]);
}

function assertCopiedRecord(copied: CopiedRecord, kind: RetainedKind): void {
  assert.equal(copied.activityId, RETAINED_COPY_FIXTURE.activityId);
  assert.equal(copied.impact, null);
  assert.deepEqual(copied.recordComments, []);
  assert.notEqual(
    copied.stableId,
    kind === "risk" ? RETAINED_COPY_FIXTURE.riskStableId : RETAINED_COPY_FIXTURE.decisionStableId,
  );
  if ("resolvedAt" in copied) {
    assert.equal(copied.resolvedAt, null);
    assert.equal(copied.owner, LEAD_FORM_FIXTURE.leadName);
  } else {
    assert.equal(copied.severity, "blocked");
    assert.equal(copied.mitigation, "Retained mitigation");
  }
}

for (const kind of ["risk", "decision"] as const) {
  void test(`retained ${kind} copies through current context without changing source or duplicating an uncertain retry`, async () => {
    await prepareRetainedCopySource();
    const before = await readRetainedCopyState();
    await command(["set", "viewport", kind === "risk" ? "1280" : "375", "900"]);
    await openLeadReport();
    const text =
      kind === "risk" ? RETAINED_COPY_FIXTURE.riskText : RETAINED_COPY_FIXTURE.decisionText;
    await openRetainedCopy(kind, text);
    assert.deepEqual(
      await readRetainedCopyState(),
      before,
      "History, context selection and prefill must not write",
    );
    await command(["network", "route", SAVE_ROUTE, "--abort"]);
    await findRole("button", `Save ${kind}`, { action: "click" });
    await waitText("The save is not confirmed.");
    assert.deepEqual(
      await readRetainedCopyState(),
      before,
      "Aborted request must not be reported saved",
    );
    await command(["network", "unroute", SAVE_ROUTE]);
    await findRole("button", `Save ${kind}`, { action: "click" });
    await waitClosed({
      role: "form",
      name: `Add ${kind} to ${LEAD_FORM_FIXTURE.activityName}`,
    });
    await waitText("Saved draft — needs details");
    await reload();
    await continueToWriteStep();
    await waitText(text);
    await waitText("Saved, unfinished");
    const after = await readRetainedCopyState();
    assert.deepEqual(
      after.source,
      before.source,
      "Source rows, comments and frozen publication must stay unchanged",
    );
    const records =
      kind === "risk"
        ? after.target.risks.filter((row) => row.risk === text)
        : after.target.decisions.filter((row) => row.text === text);
    assert.equal(records.length, 1, "Retry must create exactly one new lineage");
    const copied = records[0];
    assert(copied);
    assertCopiedRecord(copied, kind);
  });
}

void test("Fill from links to both retained drafts without replacing the target", async () => {
  await prepareRetainedCopySource();
  const before = await readRetainedCopyState();
  const period = SEED_HISTORY_REPORTS.find(({ id }) => id === OPEN_WORK_FIXTURE.archiveReportId);
  assert.ok(period);
  await openLeadReport();
  await continueToWriteStep();
  await openWeekMore();
  await findRole("switch", "Show closed (archived) report periods", { action: "click" });
  await findRole("button", "Choose past report to fill from", { action: "click" });
  const picker = { role: "region", name: "Past reports" };
  await waitScope(picker);
  await command([
    "click",
    await scopedRef(picker, { role: "button", name: new RegExp(period.weekLabel, "u") }),
  ]);
  const dialog = {
    role: "alertdialog",
    name: `Fill from ${period.weekLabel}?`,
  };
  await waitScope(dialog);
  await waitText("Drafts from that week are not copied (unfinished: 2).");
  const link = await scopedRef(dialog, { role: "link", name: "History" });
  assert.equal(await getAttr(link, "href"), "/reports");
  await command(["click", link]);
  await command(["wait", "--url", "**/reports"]);
  assert.deepEqual(await readRetainedCopyState(), before);
});
