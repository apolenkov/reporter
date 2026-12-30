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
  type Scope,
  scopedRef,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import { openWeekMore } from "../week-page.js";

registerE2eHooks();
const SAVE_ROUTE = "**/trpc/*reports.saveDraft*";

type RetainedKind = "risk" | "decision";
type RetainedState = Awaited<ReturnType<typeof readRetainedCopyState>>;
type RetainedTarget = RetainedState["target"];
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

async function openRetainedCopy(
  kind: RetainedKind,
  text: string,
  projectId: string,
): Promise<Scope> {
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
  const target = `product:${projectId}`;
  await command([
    "wait",
    "--fn",
    `Array.from(document.querySelectorAll('select[name="retained-copy-context"] option')).some(option => option.value === ${JSON.stringify(target)})`,
  ]);
  const ready = await waitScope({ role: "combobox", name: "Add to" });
  const context = oneRef(ready, "combobox", "Add to");
  await command(["select", context, target]);
  await findRole("button", `Review copied ${kind}`, { action: "click" });
  const form = {
    role: "form",
    name: `Add ${kind} to ${LEAD_FORM_FIXTURE.singleStageProductName}`,
  };
  await waitScope(form);
  await command(["wait", "--fn", "!new URL(location.href).searchParams.has('copyStableId')"]);
  return form;
}

async function checkSavedCopy(projectId: string, text: string): Promise<void> {
  await reload();
  await continueToWriteStep();
  // A phone restores only one open card, which may belong to another project.
  const toggle = `article[id="product:${projectId}"] [data-unit-collapse]`;
  if ((await getAttr(toggle, "aria-expanded")) === "false") await command(["click", toggle]);
  const list = {
    role: "list",
    name: `Risks and decisions for ${LEAD_FORM_FIXTURE.singleStageProductName}`,
  };
  const saved = scopeSnapshot(await waitScope(list), list.role, list.name);
  const rows = scopeSnapshots(saved, "listitem").filter((row) => row.snapshot.includes(text));
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert(row);
  assert.match(row.snapshot, /Saved, unfinished/u);
}

function sourceRecord(source: RetainedState["source"], kind: RetainedKind): CopiedRecord {
  assert.ok(source.publishedSnapshot);
  const [section] = source.sections;
  assert(section);
  const original =
    kind === "risk"
      ? section.risks.find((row) => row.stableId === RETAINED_COPY_FIXTURE.riskStableId)
      : section.decisions.find((row) => row.stableId === RETAINED_COPY_FIXTURE.decisionStableId);
  assert(original);
  assert.equal(original.projectId, RETAINED_COPY_FIXTURE.projectId);
  assert.deepEqual(
    original.recordComments.map((row) => row.text),
    [RETAINED_COPY_FIXTURE.comment],
  );
  return original;
}

function assertCopiedRecord(copied: CopiedRecord, original: CopiedRecord, projectId: string): void {
  assert.equal(copied.projectId, projectId);
  assert.deepEqual(copied.stageNames, [LEAD_FORM_FIXTURE.singleStageName]);
  assert.notEqual(copied.stableId, original.stableId);
  assert.notEqual(copied.id, original.id);
  assert.equal(copied.impact, null);
  assert.deepEqual(copied.recordComments, []);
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
    const original = sourceRecord(before.source, kind);
    assert.equal(before.target.projectStatuses.length, 1);
    const [target] = before.target.projectStatuses;
    assert(target);
    assert.notEqual(target.projectId, original.projectId);
    await command(["set", "viewport", kind === "risk" ? "1280" : "375", "900"]);
    await openLeadReport();
    const text = "risk" in original ? original.risk : original.text;
    const form = await openRetainedCopy(kind, text, target.projectId);
    assert.deepEqual(
      await readRetainedCopyState(),
      before,
      "History, context selection and prefill must not write",
    );
    await command(["network", "route", SAVE_ROUTE, "--abort"]);
    await command(["click", await scopedRef(form, "button", { name: "Save" })]);
    await waitText("The save is not confirmed.");
    assert.deepEqual(
      await readRetainedCopyState(),
      before,
      "Aborted request must not be reported saved",
    );
    await command(["network", "unroute", SAVE_ROUTE]);
    await command(["click", await scopedRef(form, "button", { name: "Save" })]);
    await waitClosed(form);
    await waitText("Saved draft — needs details");
    await checkSavedCopy(target.projectId, text);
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
    assertCopiedRecord(copied, original, target.projectId);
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
    await scopedRef(picker, "button", { name: new RegExp(period.weekLabel, "u") }),
  ]);
  const dialog = {
    role: "alertdialog",
    name: `Fill from ${period.weekLabel}?`,
  };
  await waitScope(dialog);
  await waitText("Drafts from that week are not copied (unfinished: 2).");
  const link = await scopedRef(dialog, "link", { name: "History" });
  assert.equal(await getAttr(link, "href"), "/reports");
  await command(["click", link]);
  await command(["wait", "--url", "**/reports"]);
  assert.deepEqual(await readRetainedCopyState(), before);
});
