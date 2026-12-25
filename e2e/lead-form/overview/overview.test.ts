import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "../access.js";
import { command, fill, findRole, getAttr, refsByRole, snapshot, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { assertFocused, centerControl } from "../focus.js";
import {
  continueToWriteStep,
  editTextName,
  entryLabel,
  LEAD_FORM_FIXTURE,
  roleText,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
} from "../helpers.js";
import {
  addActivity,
  addForm,
  addInProgress,
  expandHealth,
  historyText,
  pressSaveShortcut,
  reloadOverview,
  saveUpdate,
  startActivity,
  value,
  writeCount,
} from "../incomplete-record-drafts/overview.editing.fixtures.js";
import {
  ACTIVITY,
  assertPlacement,
  assertStatus,
  buttonNames,
  cancelUpdate,
  clickRole,
  discardChanges,
  EXTRA_UPDATES,
  HEALTH,
  HEALTH_SUMMARY,
  itemAction,
  LONG_UPDATE,
  namedBlock,
  namedRef,
  openEditor,
  PREVIOUS_TEXT,
  PRODUCT,
  quickMove,
  recordCount,
  VERDICT_BUTTONS,
  type Week,
  weekBlock,
  weekGroup,
} from "./overview.fixtures.js";

registerE2eHooks();

const PULSE = new RegExp(`^${PRODUCT} .*inspect status$`, "u");

void test("Overview shows product and activity lineage in all three weeks", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await waitText("Activities");
  const headings = await snapshot();
  assert.equal(scopeCount(headings, "heading", "Products"), 1);
  assert.equal(scopeCount(headings, "heading", "Activities"), 1);
  assert.ok(
    (await weekBlock("Planned last week", LEAD_FORM_FIXTURE.previousText, PRODUCT)).includes(
      LEAD_FORM_FIXTURE.previousText,
    ),
  );
  // Owned stages stay with the item: read aloud beside its text.
  assert.match(
    await weekBlock("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT),
    /StaticText "Development(?:, |")/u,
  );
  assert.ok(
    (await weekBlock("Next week", LEAD_FORM_FIXTURE.nextText, PRODUCT)).includes(
      LEAD_FORM_FIXTURE.nextText,
    ),
  );
  const activityScope = scopeSnapshot(headings, "article", `Activity ${ACTIVITY}`);
  assert.equal(
    refsByRole(activityScope, "button", /^.+: Edit text, (?:This|Next) week$/u).length,
    0,
  );
  assert.equal(refsByRole(activityScope, "textbox", entryLabel(ACTIVITY)).length, 1);
  assert.ok(!activityScope.snapshot.includes("owned stages"));
  // The linked products are one press away, behind the name.
  await clickRole("button", ACTIVITY);
  await waitText("Products:");
  assert.ok(
    scopeSnapshot(await snapshot(), "article", `Activity ${ACTIVITY}`).snapshot.includes(
      "Products:",
    ),
  );
});

void test("items rest as a status icon, text and stage badge", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await waitText("Activities");
  const text = LEAD_FORM_FIXTURE.currentText;
  const current = await weekGroup("This week", text, PRODUCT);
  const matchingItems = scopeSnapshots(current, "listitem").filter((row) =>
    row.snapshot.includes(text),
  );
  assert.equal(matchingItems.length, 1);
  const item = matchingItems[0];
  assert.ok(item);
  const names = buttonNames(item.snapshot);
  // The edit-details icon remains in the accessibility tree and tab order,
  // while CSS keeps it visually hidden until the row receives focus or hover.
  const expectedButtons: readonly (readonly [string, (name: string) => boolean])[] = [
    ["Choose outcome: ", (name) => name.startsWith("Choose outcome: ")],
    ["Edit text", (name) => name === editTextName(text, { rank: 1 })],
    ["Edit details: ", (name) => name.startsWith("Edit details: ")],
    ["Comments: ", (name) => /^\d+ comments?: /.test(name)],
  ];
  for (const [label, matches] of expectedButtons)
    assert.equal(names.filter(matches).length, 1, `${label}; buttons seen: ${names.join(" | ")}`);
  assert.equal(names.length, 4, `Unexpected buttons at rest: ${names.join(" | ")}`);
  const editAction = await command([
    "eval",
    `(() => {
      const row = [...document.querySelectorAll('[data-overview-item-preview]')].find(candidate => candidate.querySelector('[aria-label=${JSON.stringify(editTextName(LEAD_FORM_FIXTURE.currentText, { rank: 1 }))}]'));
      const action = row?.querySelector('[data-overview-detail-action]');
      if (!action) return 'missing';
      const opacity = getComputedStyle(action).opacity;
      return matchMedia('(pointer: fine) and (hover: hover)').matches ? opacity : opacity === '1' && getComputedStyle(action).position === 'static' ? 'touch visible' : 'touch hidden';
    })()`,
  ]);
  assert.ok(editAction.result === "0" || editAction.result === "touch visible");
  assert.match(item.snapshot, /StaticText "Development(?:, |")/u);
  const stages = await command([
    "eval",
    `(() => {
      const edit = document.querySelector('[aria-label=${JSON.stringify(editTextName(LEAD_FORM_FIXTURE.currentText, { rank: 1 }))}]');
      return (edit?.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent ?? '').join(' ');
    })()`,
  ]);
  assert.match(
    String(stages.result),
    /Development/u,
    "The stages describe the item's edit control",
  );
  assert.equal(refsByRole(item, "button", /^Choose outcome: /u).length, 1);
  // A prior commitment awaiting its verdict shows a question mark, never a
  // status control: only the verdict rail answers it.
  const previous = await weekBlock("Planned last week", PREVIOUS_TEXT, PRODUCT);
  assert.match(previous, /group "How did it go\? /u);
  assert.deepEqual(buttonNames(previous), VERDICT_BUTTONS);
});

void test("expanded units show every row and long updates stay in full", async () => {
  await openLeadReport();
  await continueToWriteStep();
  for (const text of EXTRA_UPDATES) await addActivity(text);
  await reloadOverview();
  const before = await writeCount();
  const data = await snapshot();
  const article = scopeSnapshot(data, "article", `Activity ${ACTIVITY}`);
  const refs = refsByRole(article, "button", /^\+\d+ more$/);
  assert.equal(refs.length, 0);
  for (const text of EXTRA_UPDATES) assert.ok(article.snapshot.includes(text));
  // The long update is rendered in full: nothing is clamped behind a toggle.
  assert.ok((await weekBlock("This week", LONG_UPDATE)).includes(LONG_UPDATE));
  const name = `${LONG_UPDATE}: Edit text, This week`;
  const layout = await command([
    "eval",
    `(() => {
      const button = document.querySelector('button[aria-label=' + CSS.escape(${JSON.stringify(name)}) + ']');
      const title = Array.from(button?.querySelectorAll('span') ?? [])
        .find(element => element.firstChild?.nodeType === Node.TEXT_NODE && element.textContent === ${JSON.stringify(LONG_UPDATE)});
      const article = button?.closest('article');
      if (!title || !article) return false;
      const range = document.createRange();
      range.selectNodeContents(title);
      const text = range.getBoundingClientRect();
      if (!text.width || !text.height) return false;
      for (let parent = title; parent && parent !== article.parentElement; parent = parent.parentElement) {
        const box = parent.getBoundingClientRect();
        const style = getComputedStyle(parent);
        if ((parent === button || style.overflowX !== 'visible') &&
          (text.left < box.left - 1 || text.right > box.right + 1)) return false;
        if ((parent === button || style.overflowY !== 'visible') &&
          (text.top < box.top - 1 || text.bottom > box.bottom + 1)) return false;
      }
      return true;
    })()`,
  ]);
  assert.equal(layout.result, true, "The complete update must fit in the record title");
  assert.equal(refsByRole(await snapshot(), "button", /^Show (?:full update|less): /u).length, 0);
  assert.equal(await writeCount(), before);
});

void test("report status is one summary line that expands on demand", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await waitText("Activities");
  const collapsed = scopeSnapshot(await snapshot(), "region", "Report status");
  assert.equal(scopeCount(collapsed, "DisclosureTriangle", HEALTH_SUMMARY), 1);
  assert.equal(refsByRole(collapsed, "button", / inspect status$/u).length, 0);
  await expandHealth();
  const expanded = scopeSnapshot(await snapshot(), "region", "Report status");
  assert.equal(refsByRole(expanded, "button", PULSE).length, 1);
});

void test("the item dialog preserves pending input and makes health inspection modal", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await expandHealth();
  await namedRef("button", PULSE);
  await openEditor("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT);
  const pending = `${LEAD_FORM_FIXTURE.currentText} pending`;
  await fill("Description *", pending);
  const before = await writeCount();
  const modalBackground = await command([
    "eval",
    `(() => {
      const health = document.querySelector(${JSON.stringify(HEALTH)});
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      return health !== null && dialog !== null && !dialog.contains(health) && health.closest('[aria-hidden="true"], [inert]') !== null;
    })()`,
  ]);
  assert.equal(modalBackground.result, true);
  assert.equal(refsByRole(await snapshot(), "button", PULSE).length, 0);
  assert.equal(await value("Description *"), pending);
  await cancelUpdate("This week", PRODUCT);
  await discardChanges();
  await waitClosed({ role: "dialog", name: "Edit item" });
  assert.equal(await writeCount(), before);
  await reloadOverview();
  assert.ok(
    (await weekBlock("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT)).includes(
      LEAD_FORM_FIXTURE.currentText,
    ),
  );
  assert.ok(!(await snapshot()).snapshot.includes(pending));
});

void test("health inspection without an item dialog restores focus without writes", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const before = await writeCount();
  await expandHealth();
  const detailLabel = `Status for ${PRODUCT}`;
  await clickRole("button", PULSE);
  const detail = await namedBlock("region", detailLabel);
  assert.ok(detail.includes(`All stages for ${PRODUCT}`));
  for (const label of [
    "Development",
    "Testing",
    "DevOps",
    "Support",
    "Cause",
    "Impact",
    "Mitigation",
  ])
    assert.ok(detail.includes(label));
  for (const text of [
    "Риск: внешний API контрагента нестабилен на пике трафика",
    "Влияние: задержка релиза Q2 на одну неделю",
    "Митигация: фолбэк через очередь повтора + эскалация партнёру",
  ])
    assert.ok(detail.includes(text));
  await clickRole("button", "Close status");
  // The row has no label of its own: its name is what it shows, then the action.
  assert.equal(
    (
      await command([
        "eval",
        `/^${PRODUCT} .*inspect status$/u.test(document.activeElement?.textContent ?? '')`,
      ])
    ).result,
    true,
  );
  await clickRole("button", PRODUCT);
  await namedBlock("region", detailLabel);
  await command([
    "wait",
    "--fn",
    `document.activeElement?.getAttribute('aria-label') === ${JSON.stringify(detailLabel)}`,
  ]);
  await command(["press", "Escape"]);
  assert.equal(
    (await command(["eval", "document.activeElement?.textContent?.trim()"])).result,
    PRODUCT,
  );
  assert.equal(await writeCount(), before);
});

void test("activity health stays stage-free and historical health stays read-only", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const before = await writeCount();
  const product = await roleText("article", `Product ${PRODUCT}`);
  await clickRole("button", ACTIVITY);
  const data = await snapshot();
  const detail = scopeSnapshot(data, "region", `Status for ${ACTIVITY}`);
  assert.ok(detail.snapshot.includes("Activity health is independent of linked products."));
  assert.equal(scopeCount(detail, "list", `All stages for ${ACTIVITY}`), 0);
  await clickRole("button", "Close status");
  assert.equal(await roleText("article", `Product ${PRODUCT}`), product);
  await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await clickRole("button", PRODUCT);
  const historical = await namedBlock("region", `Status for ${PRODUCT}`);
  assert.ok(historical.includes("Read-only inspection."));
  assert.doesNotMatch(historical, /- (?:textbox|checkbox|radio|combobox)\b/u);
  await clickRole("button", "Close status");
  assert.equal(await writeCount(), before);
});

for (const [width, height] of [
  [1280, 900],
  [375, 812],
] as const) {
  void test(`cancelling an entry restores visible focus at ${width}×${height}`, async () => {
    await openLeadReport();
    await continueToWriteStep();
    const entry = entryLabel(PRODUCT);
    await command(["set", "viewport", String(width), String(height)]);
    await centerControl(await namedRef("textbox", entry));
    await startActivity("E2E entry cancelled", "This week", PRODUCT);
    // The first Escape clears the text, the second closes the empty entry.
    await command(["press", "Escape"]);
    await command(["press", "Escape"]);
    await waitClosed(addForm("This week", PRODUCT));
    await assertFocused(entry);
    const visible = await command([
      "eval",
      `(() => {
        const element = document.activeElement;
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight && hit !== null && element.contains(hit);
      })()`,
    ]);
    assert.equal(
      visible.result,
      true,
      `Entry focus is outside the visible page at ${width}×${height}`,
    );
  });
}

// Edits one week's item through the canonical form and reads the saved record
// back from the Overview.
async function saveCanonicalFormEdit(week: Week): Promise<void> {
  const text = `E2E canonical ${week} activity`;
  await addActivity(text, week);
  await openEditor(week, text);
  const updated = `${text} updated`;
  await fill("Description *", updated);
  // A Next week plan carries no status: only This week has the status chips.
  if (week === "This week") await clickRole("button", "In progress");
  await pressSaveShortcut("Description *");
  await waitClosed({ role: "form", name: `${week} update for ${ACTIVITY}` });
  await saveDraft();
  await reloadOverview();
  const stored = await weekBlock(week, updated);
  // A Next week plan has no status icon: its status is read in the editor.
  if (week === "This week") await assertStatus({ column: week, text: updated }, "In progress");
  assert.equal(stored.includes("Unplanned"), week === "This week");
  await openEditor(week, updated);
  assert.equal(await value("Description *"), updated);
  if (week === "This week")
    assert.equal(await getAttr(await namedRef("button", "In progress"), "aria-pressed"), "true");
  else assert.equal(refsByRole(await snapshot(), "button", "In progress").length, 0);
  await cancelUpdate(week);
  await waitClosed({ role: "form", name: `${week} update for ${ACTIVITY}` });
}

void test("the item editor saves current and next week through the canonical form", async () => {
  await openLeadReport();
  await continueToWriteStep();
  for (const week of ["This week", "Next week"] as const) await saveCanonicalFormEdit(week);
  await addActivity(
    "E2E canonical product stages",
    "This week",
    LEAD_FORM_FIXTURE.singleStageProductName,
  );
  await reloadOverview();
  assert.ok(
    (
      await weekBlock(
        "This week",
        "E2E canonical product stages",
        LEAD_FORM_FIXTURE.singleStageProductName,
      )
    ).includes(LEAD_FORM_FIXTURE.singleStageName),
  );
});

void test("direct item actions edit details and move between current and next week", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E reversible week placement";
  await addInProgress(text);
  await itemAction({ column: "This week", text }, "More details");
  await clickRole("radio", "Next week");
  await fill("Description *", `${text} discarded`);
  await command(["press", "Escape"]);
  await discardChanges();
  await reloadOverview();
  assert.ok((await weekBlock("This week", text)).includes(text));
  await itemAction({ column: "This week", text }, "More details");
  await clickRole("radio", "Next week");
  await namedBlock("form", `Next week update for ${ACTIVITY}`);
  await saveUpdate("Next week");
  await reloadOverview();
  await assertPlacement("Next week", text);
  await itemAction({ column: "Next week", text }, "Move to this week");
  await waitText("Moved to This week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Edit item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("This week", text);
  await quickMove("This week", text);
  await waitText("Moved to Next week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Edit item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("Next week", text);
  await quickMove("Next week", text);
  await waitText("Moved to This week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Edit item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("This week", text);
  await itemAction({ column: "This week", text }, "Move to next week");
  await waitText("Moved to Next week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Edit item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("Next week", text);
  assert.equal(await recordCount(text), 1);
});

void test("Edit details changes the parent and persists its owned stage", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E canonical parent placement";
  await addActivity(text);
  await itemAction({ column: "This week", text }, "More details");
  // The form slides in from the screen edge; click once it has arrived.
  await command([
    "wait",
    "--fn",
    `(() => {
      const panel = document.querySelector('[data-slot="sheet-content"]');
      return panel !== null && panel.getAnimations().every(({ playState }) => playState === 'finished');
    })()`,
  ]);
  await findRole("DisclosureTriangle", "Edit details", { action: "click" });
  await command([
    "select",
    await namedRef("combobox", "Parent"),
    LEAD_FORM_FIXTURE.singleStageProductName,
  ]);
  const form = await namedBlock(
    "form",
    `This week update for ${LEAD_FORM_FIXTURE.singleStageProductName}`,
  );
  assert.ok(form.includes("Applied automatically"));
  await saveUpdate("This week", LEAD_FORM_FIXTURE.singleStageProductName);
  await reloadOverview();
  const row = await weekBlock("This week", text, LEAD_FORM_FIXTURE.singleStageProductName);
  assert.ok(row.includes(LEAD_FORM_FIXTURE.singleStageName));
  assert.ok(!(await namedBlock("article", `Activity ${ACTIVITY}`)).includes(text));
});
