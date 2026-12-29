import assert from "node:assert/strict";

import { command, getAttr, reload, snapshot, waitText } from "../../browser.js";
import {
  entryLabel,
  LEAD_FORM_FIXTURE,
  openEntry,
  saveDraft,
  type Scope,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitScope,
} from "../../helpers.js";
import { WEEK_HEADING } from "../../week-page.js";
import { editName, goToSlideWith, readSlides } from "../slide-deck.js";
import {
  assertModal,
  click,
  type ParentCase,
  ref,
  scopedClick,
  type SlideRecord,
  value,
  waitForOverviewParent,
  waitModal,
  waitNoModals,
  type Week,
} from "./form-controls.js";

interface NewItem {
  readonly text: string;
  readonly profile?: "demo" | "minimal";
}

async function openNewItemForm(
  parent: ParentCase,
  lane: "current" | "next",
  text: string,
): Promise<Scope> {
  const label = entryLabel(parent.name, lane);
  await openEntry(parent.name, lane);
  // The line becomes the form only once text arrives.
  await command(["fill", await ref("textbox", label), text]);
  const form: Scope = {
    role: "form",
    name: `Add item for ${parent.name}, ${lane} week`,
  };
  await waitScope(form);
  assert.equal(await value("textbox", label), text);
  return form;
}

async function chooseStageWhenOffered(
  form: Scope,
  parent: ParentCase,
  profile: "demo" | "minimal",
): Promise<void> {
  // seed-minimal.ts assigns only the first canonical stage to its product.
  // A single owned stage is applied automatically, without a chooser.
  const stagePickers = scopeCount(
    scopeSnapshot(await snapshot(), form.role, form.name),
    "button",
    /^Stage: /,
  );
  const needsStagePicker =
    profile === "demo" &&
    !parent.unstaged &&
    parent.name !== LEAD_FORM_FIXTURE.singleStageProductName;
  assert.equal(stagePickers, needsStagePicker ? 1 : 0);
  if (!needsStagePicker) return;
  await scopedClick(form, /^Stage: /);
  await click("Testing");
  assert.equal(await getAttr(await ref("button", "Testing"), "aria-pressed"), "true");
  await command(["press", "Escape"]);
}

// The unit's entry line in the week grid opens the short contextual form for
// that week once text is typed (lead-week-grid-quick-entry). Products with
// several eligible stages offer a stage popover; Development is the default.
export async function createItem(
  parent: ParentCase,
  week: Week,
  { text, profile = "demo" }: NewItem,
): Promise<void> {
  await waitText(parent.name);
  const lane = week === "Current" ? "current" : "next";
  const form = await openNewItemForm(parent, lane, text);
  await chooseStageWhenOffered(form, parent, profile);
  await scopedClick(form, "Save");
  await waitForOverviewParent(parent);
  await waitText(text);
  await saveDraft();
  // Save-and-add-another may leave the entry line focused; an empty line
  // closes on blur, which re-enables the unit's record actions.
  await command(["eval", "document.activeElement?.blur()"]);
}

async function activeName(): Promise<unknown> {
  return (
    await command([
      "eval",
      "document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim()",
    ])
  ).result;
}

export async function openSlideRecord(record: SlideRecord): Promise<void> {
  const name = await editName(record.text);
  const edit = await ref("button", name);
  await command(["focus", edit]);
  assert.equal(await activeName(), name);
  await command(["press", "Enter"]);
  const title =
    record.kind === "Decision"
      ? "Edit decision"
      : `Edit ${record.kind.toLowerCase()} — ${record.parent.name}`;
  await assertModal(title);
  const { parent } = record;
  if (parent.unstaged) {
    assert.equal(await value("combobox", "Product"), `${parent.kind}:${parent.id}`);
    const dialog = scopeSnapshot(await snapshot(), "dialog", title);
    assert.equal(scopeCount(dialog, "group", "Stage"), 0);
  }
}

export async function saveSlide(label: string): Promise<void> {
  const target = await scopedRef({ role: "dialog", name: /^Edit / }, "button", { name: label });
  assert.equal((await command(["is", "enabled", target])).enabled, true);
  await command(["focus", target]);
  assert.equal(await activeName(), label);
  await command(["press", process.platform === "darwin" ? "Meta+Enter" : "Control+Enter"]);
  await waitNoModals();
  await waitText("Slide record saved");
}

export async function deleteSlideRecord(record: SlideRecord, title: string): Promise<void> {
  await click("Delete");
  await waitModal(title, "alertdialog");
  assert.equal(scopeCount(await snapshot(), "alertdialog", title), 1);
  assert.equal(scopeCount(await snapshot(), "dialog"), 0);
  await scopedClick({ role: "alertdialog", name: title }, "Cancel");
  await waitNoModals();
  await openSlideRecord(record);
  await click("Delete");
  await waitModal(title, "alertdialog");
  await scopedClick({ role: "alertdialog", name: title }, "Delete");
  await waitNoModals();
  await waitText("Slide record deleted");
  await reload();
  await waitScope(WEEK_HEADING);
  assert.equal((await readSlides()).includes(record.text), false);
  await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
}

export async function saveRequestCount(): Promise<number> {
  const data = await command(["network", "requests"]);
  assert.ok(Array.isArray(data.requests), "Expected tracked network requests");
  const requests: readonly unknown[] = data.requests;
  return requests.filter((request) => {
    assert.ok(typeof request === "object" && request !== null);
    const entry = request as Record<string, unknown>;
    assert.equal(typeof entry.url, "string");
    assert.equal(typeof entry.method, "string");
    return entry.method === "POST" && (entry.url as string).includes("reports.saveDraft");
  }).length;
}
