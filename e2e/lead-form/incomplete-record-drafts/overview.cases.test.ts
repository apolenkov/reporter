import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "../access.js";
import {
  command,
  fill,
  findRole,
  getAttr,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { centerControl } from "../focus.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import {
  ACTIVITY,
  assertStatus,
  buttonNames,
  cancelUpdate,
  chooseStatus,
  clickRef,
  clickRole,
  columnBlocks,
  discardChanges,
  itemAction,
  namedBlock,
  namedRef,
  openEditor,
  PREVIOUS_TEXT,
  PRODUCT,
  recordCount,
  RESOLVE_PLAN_FORM,
  roleNames,
  STATUS_CHOICES,
  statusButtonCount,
  statusButtonName,
  TERMINAL_SUMMARY,
  VERDICT_BUTTONS,
  waitStatus,
  weekBlock,
  weekControl,
  weekGroup,
  weekGroups,
} from "../overview/overview.fixtures.js";
import {
  answerMenu,
  assertDecided,
  chooseVerdict,
  pendingRow,
  question,
} from "../tests/sections/last-week.js";
import { openReviewStep } from "../week-page.js";
import {
  addActivity,
  addInProgress,
  expandOpenWork,
  historyText,
  openWorkOutcome,
  recoverWork,
  RECOVERY_CASES,
  reloadOverview,
  saveUpdate,
  value,
  writeCount,
} from "./overview.editing.fixtures.js";

registerE2eHooks();

// Next week plans carry no status (see the superseded table), so only This week
// records persist a chosen status.
for (const week of ["This week"] as const) {
  for (const status of ["Not started", ...STATUS_CHOICES]) {
    void test(`status persists ${week} ${status}`, async () => {
      await openLeadReport();
      await continueToWriteStep();
      const text = `E2E ${week} ${status} status`;
      await addActivity(text, week);
      await openEditor(week, text);
      await clickRole("button", status);
      if (status === "Paused") {
        await clickRole("button", "Save");
        await waitText("A reason is required to pause an item.");
        await fill("Pause reason *", "E2E waiting on a dependency");
      }
      await saveUpdate(week);
      await reloadOverview();
      await assertStatus({ column: week, text, unplanned: true }, status);
      await openEditor(week, text);
      assert.equal(await getAttr(await namedRef("button", status), "aria-pressed"), "true");
      if (status === "Paused")
        assert.equal(await value("Pause reason *"), "E2E waiting on a dependency");
      await cancelUpdate(week);
      await waitClosed({
        role: "form",
        name: `${week} update for ${ACTIVITY}`,
      });
    });
  }
}

void test("the status icon menu changes status in place and Paused asks for a reason", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E status icon menu";
  await addActivity(text);
  await assertStatus({ column: "This week", text, unplanned: true }, "Done");
  // A pause needs a reason before the inline status flow can patch the item.
  await chooseStatus({ column: "This week", text }, "Paused");
  await namedRef("textbox", `Paused reason — ${text}`);
  await command(["press", "Escape"]);
  assert.equal(refsByRole(await snapshot(), "textbox", `Paused reason — ${text}`).length, 0);
  await assertStatus({ column: "This week", text, unplanned: true }, "Done");
  for (const status of ["Not started", "Postponed", "In progress", "Done"]) {
    await chooseStatus({ column: "This week", text }, status);
    await waitStatus({ column: "This week", text, unplanned: true }, status);
  }
  await saveDraft();
  await reloadOverview();
  await assertStatus({ column: "This week", text, unplanned: true }, "Done");
  assert.equal(await statusButtonCount(text), 1);
});

void test("leaving Paused clears the saved reason", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E pause reason is cleared";
  await addActivity(text);
  await openEditor("This week", text);
  await clickRole("button", "Paused");
  await fill("Pause reason *", "E2E reason to clear");
  await saveUpdate("This week");
  await openEditor("This week", text);
  await clickRole("button", "In progress");
  await saveUpdate("This week");
  await reloadOverview();
  assert.ok(!(await weekBlock("This week", text)).includes("E2E reason to clear"));
  await openEditor("This week", text);
  await clickRole("button", "Paused");
  assert.equal(await value("Pause reason *"), "");
  await cancelUpdate("This week");
  await discardChanges();
});

void test("covering risk locks canonical item status", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const before = await writeCount();
  // A covering risk disables status choices and explains how to unlock them.
  await clickRef(
    await weekControl(
      { column: "This week", text: LEAD_FORM_FIXTURE.currentText, parent: PRODUCT },
      "button",
      statusButtonName(LEAD_FORM_FIXTURE.currentText),
    ),
  );
  await waitText("Set by risk:");
  assert.equal(await getAttr(await namedRef("menuitem", "Done"), "aria-disabled"), "true");
  await command(["press", "Escape"]);
  assert.equal(await writeCount(), before);
  await openEditor("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT);
  await waitScope({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  const data = await snapshot();
  const form = scopeSnapshot(data, "form", `This week update for ${PRODUCT}`);
  assert.ok(
    form.snapshot.includes(
      "Status is set by the covering risk/blocker — edit the risk in its card.",
    ),
  );
  assert.equal(scopeCount(form, "group", "Status"), 0);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  await assertStatus(
    { column: "This week", text: LEAD_FORM_FIXTURE.currentText, parent: PRODUCT },
    "In progress",
  );
});

void test("Resolve plan records Done immediately with retained audit", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E terminal completed result";
  await addInProgress(text);
  await itemAction({ column: "This week", text }, "Resolve plan");
  await clickRef(await namedRef("button", "Done", RESOLVE_PLAN_FORM));
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus({ column: "This week", text }, "Done");
  await findRole("DisclosureTriangle", "History 1", { action: "click" });
  assert.ok(
    (await weekBlock("This week", text)).includes(`Completed by ${LEAD_FORM_FIXTURE.leadName}`),
  );
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

// A Next week plan has no status menu, so only a This week item reaches the
// outcome flow (see the superseded table for the removed Next week variant).
for (const week of ["This week"] as const) {
  void test(`Resolve plan records Won't do and Restore preserves audit in ${week}`, async () => {
    await openLeadReport();
    const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
    await openLeadReport();
    await continueToWriteStep();
    const text = `E2E terminal ${week} cancelled plan`;
    await addInProgress(text, week);
    await itemAction({ column: week, text }, "Resolve plan");
    const before = await writeCount();
    await clickRef(
      await namedRef("button", "Cancel", {
        role: "form",
        name: "Resolve plan",
      }),
    );
    await waitClosed({ role: "form", name: "Resolve plan" });
    assert.equal(await writeCount(), before);
    await itemAction({ column: week, text }, "Resolve plan");
    await clickRole("button", "Won't do");
    await clickRole("button", "Save outcome");
    await waitText("Explain why this plan will not be done.");
    await fill("Why won't this be done?", "E2E superseded requirement");
    await clickRole("button", "Save outcome");
    await waitClosed({ role: "form", name: "Resolve plan" });
    await reloadOverview();
    await assertStatus({ column: week, text }, "Won't do");
    assert.ok((await weekBlock(week, text)).includes("Won't do · E2E superseded requirement"));
    await clickRef(await weekControl({ column: week, text }, "button", "Restore"));
    await waitText("Plan restored");
    await waitClosed({ role: "form", name: "Restore plan" });
    await reloadOverview();
    assert.equal(refsByRole(await snapshot(), "button", "Restore").length, 0);
    const historyGroup = await weekGroup(week, text);
    assert.match(historyGroup.snapshot, /DisclosureTriangle "History 2" \[expanded=false\]/u);
    const titleSelector = `.overview-record-trigger[aria-label=${JSON.stringify(
      `${text}: Edit text, ${week}`,
    )}]`;
    const historySelector = `[data-overview-item-preview]:has(${titleSelector}) details > summary`;
    const historyDetails = `[data-overview-item-preview]:has(${titleSelector}) details`;
    const geometry = await command([
      "eval",
      `(() => {
        const summaries = [...document.querySelectorAll(${JSON.stringify(historySelector)})];
        const summary = summaries[0];
        if (!summary) return null;
        summary.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        const rect = summary.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return {
          count: summaries.length,
          width: rect.width,
          height: rect.height,
          hitIsDescendant: summary.contains(hit),
          hit: hit ? { tag: hit.tagName, className: hit.className, text: hit.textContent?.trim() } : null,
          rowHasSummary: summary.closest('[data-overview-item-preview]')?.querySelector('details > summary') === summary,
        };
      })()`,
    ]);
    const geometryResult = geometry.result;
    assert.ok(
      typeof geometryResult === "object" &&
        geometryResult !== null &&
        !Array.isArray(geometryResult),
      `Expected History summary geometry, got ${JSON.stringify(geometryResult)}`,
    );
    const geometryData = geometryResult as {
      width?: unknown;
      height?: unknown;
      hitIsDescendant?: unknown;
      hit?: unknown;
      rowHasSummary?: unknown;
    };
    assert.ok(
      typeof geometryData.width === "number" && geometryData.width > 0,
      "History summary has visible width",
    );
    assert.ok(
      typeof geometryData.height === "number" && geometryData.height > 0,
      "History summary has visible height",
    );
    assert.equal(
      geometryData.hitIsDescendant,
      true,
      `History summary center hit: ${JSON.stringify(geometryData)}`,
    );
    assert.equal(geometryData.rowHasSummary, true);
    await centerControl(historySelector);
    await command(["click", historySelector]);
    await command([
      "wait",
      "--fn",
      `document.querySelector(${JSON.stringify(historyDetails)})?.open === true`,
    ]);
    await waitSnapshot(
      (data) =>
        weekGroups(data, { column: week, text, parent: ACTIVITY }).some((group) =>
          group.snapshot.includes('DisclosureTriangle "History 2" [expanded=true]'),
        ),
      "Expected restored row History disclosure to open",
    );
    await command(["click", historySelector]);
    await command([
      "wait",
      "--fn",
      `document.querySelector(${JSON.stringify(historyDetails)})?.open === false`,
    ]);
    await command(["focus", historySelector]);
    await command(["press", "Enter"]);
    await command([
      "wait",
      "--fn",
      `document.querySelector(${JSON.stringify(historyDetails)})?.open === true`,
    ]);
    const row = await weekBlock(week, text);
    assert.ok(row.includes(`Marked Won't do by ${LEAD_FORM_FIXTURE.leadName}`));
    assert.ok(row.includes("E2E superseded requirement"));
    assert.ok(row.includes(`Restored plan by ${LEAD_FORM_FIXTURE.leadName}`));
    assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
  });
}

void test("open work Done records the changed result and readable prior text", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  // Reopening history still uses the full outcome editor. The one-click
  // answers on pending rows intentionally keep the original description.
  const source = OPEN_WORK_FIXTURE.cancelled;
  await openWorkOutcome(source, "Reopen in this report");
  await clickRole("button", "Continue");
  await fill("This period's update", "E2E finished recovered historical work");
  await clickRef(await namedRef("button", "Done", RESOLVE_PLAN_FORM));
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus(
    { column: "This week", text: "E2E finished recovered historical work" },
    "Done",
  );
  await findRole("DisclosureTriangle", "History 1", { action: "click" });
  const current = await weekBlock("This week", "E2E finished recovered historical work");
  assert.ok(current.includes(`Completed by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.ok(current.includes(`Previous: ${source}`));
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

for (const [text, action, outcome] of RECOVERY_CASES) {
  void test(`open work ${text} ${action} creates a ${outcome} commitment without changing history`, async () => {
    await openLeadReport();
    const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
    await openLeadReport();
    assert.equal(refsByRole(await pendingRow(text), "button", question(text)).length, 1);
    await recoverWork(text, action, outcome);
    assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
  });
}

for (const text of [OPEN_WORK_FIXTURE.completed, OPEN_WORK_FIXTURE.cancelled]) {
  void test(`Reopen in this report restores ${text} without changing history`, async () => {
    await openLeadReport();
    const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
    await openLeadReport();
    await continueToWriteStep();
    await expandOpenWork();
    const observed = await snapshot();
    assert.equal(
      scopeCount(observed, "DisclosureTriangle", TERMINAL_SUMMARY),
      1,
      `Terminal work; names seen: ${roleNames(observed, "DisclosureTriangle")}`,
    );
    await recoverWork(text, "Reopen in this report", "Plan next");
    assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
  });
}

void test("Previous remains read-only", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const before = await writeCount();
  const planned = await weekGroup("Planned last week", PREVIOUS_TEXT, PRODUCT);
  assert.deepEqual(buttonNames(planned.snapshot), VERDICT_BUTTONS);
  const previous = (await pendingRow(PREVIOUS_TEXT)).snapshot;
  assert.ok(previous.includes(PREVIOUS_TEXT));
  // No control edits, moves or sets the status of the prior-week occurrence:
  // only the verdict rail acts, and it writes the selected week.
  assert.doesNotMatch(
    previous,
    /(?:button|menuitem) "(?:[^"]*: (?:Edit|View) text, |All statuses: |Mark done: |Choose outcome: |Move to (?:this|next) week|Restore")/u,
  );
  assert.equal(
    buttonNames(previous).filter((name) => name !== question(PREVIOUS_TEXT)).length,
    0,
    `Previous buttons: ${buttonNames(previous).join(" | ")}`,
  );
  // Step 2 hides Last week; Step 3 preview shows the read-only Last week section.
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  const lastWeek = columnBlocks(await namedBlock("article", `Product ${PRODUCT}`), "Last week");
  assert.ok(lastWeek.length > 0);
  for (const cell of lastWeek) assert.equal(buttonNames(cell).length, 0, cell);
  await reload();
  await waitScope({ role: "region", name: "Section preview before submission" });
  assert.ok((await pendingRow(PREVIOUS_TEXT)).snapshot.includes(PREVIOUS_TEXT));
  assert.equal(await writeCount(), before);
});

void test("Previously planned offers every verdict on the row", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const prior = await weekGroup("Planned last week", PREVIOUS_TEXT, PRODUCT);
  const rail = scopeSnapshot(prior, "group", `What about it? ${PREVIOUS_TEXT}`);
  for (const name of VERDICT_BUTTONS) assert.equal(scopeCount(rail, "button", name), 1);
  const menu = await answerMenu(PREVIOUS_TEXT);
  assert.equal(scopeCount(menu, "menuitem"), VERDICT_BUTTONS.length);
});

for (const [verdict, column, status] of [
  ["Done", "This week", "Done"],
  ["Continue this week", "This week", "In progress"],
  ["Move to next week", "Next week", "Planned"],
] as const) {
  void test(`Previously planned ${verdict} verdict writes ${column} ${status} and leaves the prior week unchanged`, async () => {
    await openLeadReport();
    const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
    await openLeadReport();
    await chooseVerdict(PREVIOUS_TEXT, verdict);
    await assertDecided(column);
    await assertStatus({ column, text: PREVIOUS_TEXT, parent: PRODUCT }, status);
    await reloadOverview();
    await assertDecided(column);
    await assertStatus({ column, text: PREVIOUS_TEXT, parent: PRODUCT }, status);
    assert.equal(await recordCount(PREVIOUS_TEXT), 1);
    assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
  });
}
