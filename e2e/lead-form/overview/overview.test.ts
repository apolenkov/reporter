import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "../access.js";
import { command, fill, getAttr, refsByRole, snapshot, waitText } from "../browser.js";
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
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import {
  addActivity,
  addForm,
  addInProgress,
  historyText,
  reloadOverview,
  saveUpdate,
  startActivity,
  value,
  writeCount,
} from "../incomplete-record-drafts/overview.editing.fixtures.js";
import { saveCanonicalFormEdit } from "../tests/sections/canonical-edit.js";
import { openCarryStep, openReviewStep } from "../week-page.js";
import {
  ACTIVITY,
  assertPlacement,
  buttonNames,
  cancelUpdate,
  clickRole,
  discardChanges,
  EXTRA_UPDATES,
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
  weekBlock,
  weekGroup,
} from "./overview.fixtures.js";

registerE2eHooks();

void test("Overview shows product and activity lineage in all three weeks", async () => {
  await openLeadReport();
  const carry = await waitScope({ role: "list", name: "Unfinished items from last week" });
  const prior = scopeSnapshot(carry, "list", "Unfinished items from last week");
  assert.equal(refsByRole(prior, "checkbox", `Mark: ${PREVIOUS_TEXT}`).length, 1);
  await continueToWriteStep();
  const headings = await snapshot();
  assert.equal(scopeCount(headings, "article", `Product ${PRODUCT}`), 1);
  assert.equal(scopeCount(headings, "article", `Product ${ACTIVITY}`), 1);
  assert.equal(scopeCount(headings, "heading", "Products"), 0);
  assert.equal(scopeCount(headings, "heading", "Activities"), 0);
  assert.equal(scopeCount(headings, "list", "Unfinished items from last week"), 0);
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
  const activityScope = scopeSnapshot(headings, "article", `Product ${ACTIVITY}`);
  assert.equal(
    refsByRole(activityScope, "button", /^.+: Edit text, (?:This|Next) week$/u).length,
    0,
  );
  assert.equal(refsByRole(activityScope, "textbox", entryLabel(ACTIVITY)).length, 1);
  assert.ok(!activityScope.snapshot.includes("owned stages"));
  // The read-only preview keeps linked products behind the activity name.
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  await clickRole("button", ACTIVITY);
  await waitText("Products:");
  assert.ok(
    scopeSnapshot(await snapshot(), "article", `Product ${ACTIVITY}`).snapshot.includes(
      "Products:",
    ),
  );
});

void test("items rest as a status icon, text and stage badge", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = LEAD_FORM_FIXTURE.currentText;
  const current = await weekGroup("This week", text, PRODUCT);
  const matchingItems = scopeSnapshots(current, "listitem").filter((row) =>
    row.snapshot.includes(text),
  );
  assert.equal(matchingItems.length, 1);
  const item = matchingItems[0];
  assert.ok(item);
  const names = buttonNames(item.snapshot);
  // Actions stay in the accessibility tree even when a mouse is outside the row.
  const expectedButtons: readonly (readonly [string, (name: string) => boolean])[] = [
    ["All statuses", (name) => name === `All statuses: ${text}`],
    ["Edit text", (name) => name === editTextName(text, { priority: true })],
    ["Edit details: ", (name) => name.startsWith("Edit details: ")],
    ["Comments: ", (name) => /^\d+ comments?: /.test(name)],
  ];
  for (const [label, matches] of expectedButtons)
    assert.equal(names.filter(matches).length, 1, `${label}; buttons seen: ${names.join(" | ")}`);
  const [trigger] = refsByRole(item, "button", `All statuses: ${text}`);
  assert.ok(trigger);
  assert.equal(await getAttr(trigger, "aria-description"), "In progress · Unplanned");
  assert.equal(names.length, 4, `Unexpected buttons at rest: ${names.join(" | ")}`);
  const editAction = await command([
    "eval",
    `(() => {
      const row = [...document.querySelectorAll('[data-overview-item-preview]')].find(candidate => candidate.querySelector('[aria-label=${JSON.stringify(editTextName(LEAD_FORM_FIXTURE.currentText, { priority: true }))}]'));
      const action = row?.querySelector('[data-overview-detail-action]');
      if (!action) return 'missing';
      const opacity = getComputedStyle(action).opacity;
      const desktop = matchMedia('(min-width: 48rem) and (pointer: fine) and (hover: hover)').matches;
      const resting = !row.matches(':hover, :focus-within, [data-open="true"]');
      const quiet = desktop && !matchMedia('(any-pointer: coarse)').matches && resting;
      return opacity === (quiet ? '0' : '1') && getComputedStyle(action).position === 'static';
    })()`,
  ]);
  assert.equal(editAction.result, true, "Detail action follows the pointer and focus state");
  assert.match(item.snapshot, /StaticText "Development(?:, |")/u);
  const stages = await command([
    "eval",
    `(() => {
      const edit = document.querySelector('[aria-label=${JSON.stringify(editTextName(LEAD_FORM_FIXTURE.currentText, { priority: true }))}]');
      return (edit?.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent ?? '').join(' ');
    })()`,
  ]);
  assert.match(
    String(stages.result),
    /Development/u,
    "The stages describe the item's edit control",
  );
  assert.equal(refsByRole(item, "button", /^All statuses: /u).length, 1);
  // Last week's choices belong on the first step, not beside a current item.
  assert.equal(scopeCount(current, "button", /^What about it\? /u), 0);
  await openCarryStep();
  const before = await waitScope({ role: "list", name: "Unfinished items from last week" });
  const list = scopeSnapshot(before, "list", "Unfinished items from last week");
  const prior = scopeSnapshots(list, "listitem").filter((row) =>
    row.snapshot.includes(PREVIOUS_TEXT),
  );
  assert.equal(prior.length, 1);
  const question = `What about it? ${PREVIOUS_TEXT}: What about it?`;
  assert.deepEqual(buttonNames(prior[0]?.snapshot ?? ""), [question]);
  await clickRole("button", question);
  const menu = await waitSnapshot(
    (data) => scopeCount(data, "menuitem") === VERDICT_BUTTONS.length,
    "Expected the five answers for this work",
  );
  assert.deepEqual(
    scopeSnapshots(menu, "menuitem").map((row) => row.snapshot.split('"')[1]),
    VERDICT_BUTTONS,
  );
  await command(["press", "Escape"]);
});

void test("expanded units show every row and long updates stay in full", async () => {
  await openLeadReport();
  await continueToWriteStep();
  for (const text of EXTRA_UPDATES) await addActivity(text);
  await reloadOverview();
  const before = await writeCount();
  const data = await snapshot();
  const article = scopeSnapshot(data, "article", `Product ${ACTIVITY}`);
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

void test("status and support counts stay on the editable card, with no manual override", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const data = await snapshot();
  assert.equal(scopeCount(data, "region", "Report status"), 0);
  const card = scopeSnapshot(data, "article", `Product ${PRODUCT}`);
  assert.equal(scopeCount(card, "button", PRODUCT), 0);
  assert.equal(scopeCount(card, "button", /inspect status$/u), 0);
  assert.equal(scopeCount(card, "list", `Risks and decisions for ${PRODUCT}`), 1);
  assert.equal(scopeCount(card, "StaticText", "Blocked"), 1);
  assert.equal(scopeCount(card, "StaticText", "1 risk · 2 decisions"), 1);
  assert.equal(refsByRole(card, "button", "+ Risk").length, 1);
  assert.equal(refsByRole(card, "button", "+ Decision").length, 1);
});

void test("the item dialog preserves pending input and isolates the card actions", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const productCard = { role: "article", name: `Product ${PRODUCT}` };
  await waitScope(productCard);
  const collapse = `Collapse ${PRODUCT}`;
  await namedRef("button", collapse);
  await openEditor("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT);
  const pending = `${LEAD_FORM_FIXTURE.currentText} pending`;
  await fill("Description *", pending);
  const before = await writeCount();
  const modalBackground = await command([
    "eval",
    `(() => {
      const health = document.querySelector('article[data-lead-card][aria-label=${JSON.stringify(productCard.name)}] [data-testid="week-header"]');
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      return health !== null && dialog !== null && !dialog.contains(health) && health.closest('[aria-hidden="true"], [inert]') !== null;
    })()`,
  ]);
  assert.equal(modalBackground.result, true);
  assert.equal(refsByRole(await snapshot(), "button", collapse).length, 0);
  assert.equal(await value("Description *"), pending);
  await cancelUpdate("This week", PRODUCT);
  await discardChanges();
  await waitClosed({ role: "dialog", name: "Item" });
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
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  const detailLabel = `Status for ${PRODUCT}`;
  await clickRole("button", PRODUCT);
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
  await assertFocused(PRODUCT);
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
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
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

void test("the record window and direct actions move an item between current and next week", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E reversible week placement";
  await addInProgress(text);
  await openEditor("This week", text);
  await clickRole("radio", "Next week");
  await fill("Description *", `${text} discarded`);
  await command(["press", "Escape"]);
  await discardChanges();
  await reloadOverview();
  assert.ok((await weekBlock("This week", text)).includes(text));
  await openEditor("This week", text);
  await clickRole("radio", "Next week");
  await namedBlock("form", `Next week update for ${ACTIVITY}`);
  await saveUpdate("Next week");
  await reloadOverview();
  await assertPlacement("Next week", text);
  await itemAction({ column: "Next week", text }, "Move to this week");
  await waitText("Moved to This week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("This week", text);
  await quickMove("This week", text);
  await waitText("Moved to Next week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("Next week", text);
  await quickMove("Next week", text);
  await waitText("Moved to This week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("This week", text);
  await itemAction({ column: "This week", text }, "Move to next week");
  await waitText("Moved to Next week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("Next week", text);
  assert.equal(await recordCount(text), 1);
});

void test("the record window changes the parent and persists its owned stage", async () => {
  await openLeadReport();
  await continueToWriteStep();
  const text = "E2E canonical parent placement";
  await addActivity(text);
  await openEditor("This week", text);
  await waitScope({ role: "form", name: `This week update for ${ACTIVITY}` });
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
  assert.ok(!(await namedBlock("article", `Product ${ACTIVITY}`)).includes(text));
});
