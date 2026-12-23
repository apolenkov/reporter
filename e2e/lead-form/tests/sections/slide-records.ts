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
    parent.kind === "product" &&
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
  const data = await snapshot();
  const candidates = Object.entries(data.refs).filter(
    ([, entry]) =>
      entry.role === "button" &&
      (entry.name ?? "").startsWith(`${record.text}: `) &&
      /: (?:expand|collapse) full details for /.test(entry.name ?? ""),
  );
  assert.equal(candidates.length, 1, `Expected one row for ${record.text}`);
  const candidate = candidates.at(0);
  assert.ok(candidate);
  const [id, entry] = candidate;
  const rowName = entry.name;
  assert.ok(rowName);
  const hoverLabel = rowName.replace(/^.*: (?:expand|collapse) full details for /u, "");
  if (rowName.includes(": expand full details for ")) await command(["click", `@${id}`]);
  const editName = `Edit ${hoverLabel}: ${record.text}`;
  const edit = await ref("button", editName);
  await command(["focus", edit]);
  assert.equal(await activeName(), editName);
  await command(["press", "Enter"]);
  await assertModal(
    record.kind === "Decision"
      ? "Edit decision"
      : `Edit ${record.kind.toLowerCase()} — ${record.parent.name}`,
  );
}

export async function saveSlide(label: string): Promise<void> {
  const target = await scopedRef({ role: "dialog", name: /^Edit / }, "button", label);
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
  await waitText(record.text);
  await openSlideRecord(record);
  await click("Delete");
  await waitModal(title, "alertdialog");
  await scopedClick({ role: "alertdialog", name: title }, "Delete");
  await waitNoModals();
  await waitText("Slide record deleted");
  await reload();
  await waitText("My Report");
  await waitText(LEAD_FORM_FIXTURE.currentText);
  assert.equal((await snapshot()).snapshot.includes(record.text), false);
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
