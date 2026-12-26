import assert from "node:assert/strict";

import { type BrowserSnapshot, command, getAttr, refsByRole, snapshot } from "../browser.js";
import { centerControl } from "../focus.js";
import {
  LEAD_FORM_FIXTURE,
  type Scope,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import { RECORD_GEOMETRY_SCRIPT, STICKY_OFFSET_PX_SCRIPT } from "./record-geometry.js";

const DISCARD_CHANGES = "Discard changes?";
const MORE_DETAILS = "More details";

export type Week = "This week" | "Next week";

// "Planned last week" is a prior commitment still awaiting its verdict: a named
// group inside the This week cell of the work item's row.
export type Column = Week | "Last week" | "Planned last week";

export type ItemAction =
  "More details" | "Resolve plan" | "Move to next week" | "Move to this week";

/** A work item in the weekly grid: its column, its text, and the unit that owns it. */
export interface WorkItem<C extends Column = Column> {
  readonly column: C;
  readonly text: string;
  /** The Activity or Product owning the item; defaults to ACTIVITY. */
  readonly parent?: string;
}

export const ACTIVITY = LEAD_FORM_FIXTURE.activityName;

export const PRODUCT = LEAD_FORM_FIXTURE.productName;

export const PREVIOUS_TEXT = LEAD_FORM_FIXTURE.previousText;
export const VERDICT_BUTTONS: readonly string[] = [
  "Done",
  "In progress",
  "Next week",
  "Paused…",
  "Won’t do…",
];

export const LONG_UPDATE =
  "E2E long activity update verifies that the complete description remains available after collapsing and expanding the overview preview without writing data";

export const EXTRA_UPDATES = [
  LONG_UPDATE,
  "E2E additional activity update alpha",
  "E2E additional activity update beta",
] as const;

export const STATUS_CHOICES = ["In progress", "Paused", "Postponed", "Done"] as const;

export const ITEM_LIMIT_MESSAGE = "The section has reached its item limit.";

export const REGISTER_NAME = "Open work from earlier periods";

export const REGISTER = `section[aria-label="${REGISTER_NAME}"]`;

export const OPEN_ITEMS_SUMMARY = /^\d+ earlier open items?$/u;

export const TERMINAL_SUMMARY = /^Completed and cancelled work \(\d+\)$/u;

export const HEALTH = 'section[aria-label="Report status"]';

export const HEALTH_SUMMARY =
  /^Report status · \d+ blocked · \d+ at risk · \d+ missing status · \d+ (?:product or activity|products and activities) in total(?: · Products with a status but without a risk or blocker: \d+)?$/u;

export async function namedBlock(role: string, name: string): Promise<string> {
  return scopeSnapshot(await snapshot(), role, name).snapshot;
}

export function roleNames(data: BrowserSnapshot, role: string): string {
  return JSON.stringify(scopeSnapshots(data, role).map((scope) => scope.snapshot.split("\n")[0]));
}

export function buttonNames(block: string): string[] {
  return Array.from(block.matchAll(/- button "((?:\\.|[^"\\])*)"/gu), (match) => match[1] ?? "");
}

export function escapePattern(text: string): string {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
}

export async function namedRef(
  role: string,
  name: string | RegExp,
  scope?: Scope,
): Promise<string> {
  const observed = await snapshot();
  const data = scope ? scopeSnapshot(observed, scope.role, scope.name) : observed;
  const refs = refsByRole(data, role, name);
  assert.equal(refs.length, 1, `${role}: ${String(name)}; names seen: ${roleNames(data, role)}`);
  const ref = refs[0];
  assert.ok(ref);
  return ref;
}

// Centre the control before clicking: at the viewport edge the fixed completion
// cluster covers it and agent-browser refuses to click through.
export async function clickRef(ref: string): Promise<void> {
  await command(["scrollintoview", ref]);
  await command(["click", ref]);
}

export async function clickRole(role: string, name: string | RegExp): Promise<void> {
  await clickRef(await namedRef(role, name));
}

// Closing the modal form leaves the record's editing popover open; it is
// dismissed here unless a discard confirmation is still pending.
export async function cancelUpdate(week: Week, parent: string = ACTIVITY): Promise<void> {
  const form = { role: "form", name: `${week} update for ${parent}` };
  // A tall form (long text and next step) leaves Cancel below the fold.
  const cancel = await namedRef("button", "Cancel", form);
  await centerControl(cancel);
  await command(["click", cancel]);
  const settled = await waitSnapshot(
    (data) =>
      scopeCount(data, form.role, form.name) === 0 ||
      scopeCount(data, "alertdialog", DISCARD_CHANGES) === 1,
    "Expected the form to close or ask to discard",
  );
  if (scopeCount(settled, "alertdialog", DISCARD_CHANGES) === 0) await closeRecordPopover();
}

export async function closeRecordPopover(): Promise<void> {
  if (scopeCount(await snapshot(), RECORD_POPOVER.role, "Item") === 0) return;
  // Keyboard activation: the popover of a 500-character record is taller than
  // the viewport, so a pointer cannot reach its Cancel button.
  await command(["focus", await namedRef("button", "Cancel", RECORD_POPOVER)]);
  await command(["press", "Enter"]);
  await waitClosed(RECORD_POPOVER);
}

export async function discardChanges(): Promise<void> {
  const scope = { role: "alertdialog", name: DISCARD_CHANGES };
  await waitScope(scope);
  await clickRef(await namedRef("button", "Discard", scope));
  await waitClosed(scope);
  await closeRecordPopover();
}

async function expandUnit(parent: string = ACTIVITY, kind = "Activity"): Promise<void> {
  const data = await snapshot();
  const article = scopeSnapshot(data, "article", `${kind} ${parent}`);
  const more = refsByRole(article, "button", /^\+\d+ more$/);
  assert.ok(more.length <= 1);
  if (more[0]) await clickRef(more[0]);
}

// Column cells are groups named after the week heading; a prior commitment is
// the group named "Planned last week: <text>".
function columnName(column: Column): RegExp {
  return column === "Planned last week"
    ? /^Planned last week: /u
    : new RegExp(`^${column.toUpperCase()}`, "u");
}

export function weekGroups(data: BrowserSnapshot, item: WorkItem): BrowserSnapshot[] {
  const { column, text, parent = ACTIVITY } = item;
  const kind = parent === ACTIVITY ? "Activity" : "Product";
  const article = scopeSnapshot(data, "article", `${kind} ${parent}`);
  return scopeSnapshots(article, "group", columnName(column)).filter((group) =>
    group.snapshot.includes(text),
  );
}

// The one column group of a unit that holds this text, with its element refs.
export async function weekGroup(
  column: Column,
  text: string,
  parent: string = ACTIVITY,
): Promise<BrowserSnapshot> {
  await expandUnit(parent, parent === ACTIVITY ? "Activity" : "Product");
  const matching = weekGroups(await snapshot(), { column, text, parent });
  assert.equal(matching.length, 1, `${column}: ${text}`);
  const group = matching[0];
  assert.ok(group);
  return group;
}

export async function weekBlock(
  column: Column,
  text: string,
  parent: string = ACTIVITY,
): Promise<string> {
  return (await weekGroup(column, text, parent)).snapshot;
}

// Names repeat across columns, so every item control is taken from its column.
export async function weekControl(
  item: WorkItem,
  role: string,
  name: string | RegExp,
): Promise<string> {
  const { column, text, parent = ACTIVITY } = item;
  const group = await weekGroup(column, text, parent);
  const refs = refsByRole(group, role, name);
  assert.equal(
    refs.length,
    1,
    `${column} ${role}: ${String(name)}; names seen: ${roleNames(group, role)}`,
  );
  const ref = refs[0];
  assert.ok(ref);
  return ref;
}

export function columnBlocks(article: string, week: Column): string[] {
  return scopeSnapshots({ snapshot: article, refs: {} }, "group", columnName(week)).map(
    (group) => group.snapshot,
  );
}

export async function assertPlacement(week: Week, text: string): Promise<void> {
  await weekBlock(week, text);
  const article = await namedBlock("article", `Activity ${ACTIVITY}`);
  for (const candidate of ["This week", "Next week"] as const) {
    assert.equal(
      columnBlocks(article, candidate).filter((group) => group.includes(text)).length,
      candidate === week ? 1 : 0,
    );
  }
}

// The adjacent menu stays available even when the primary icon writes Done.
export function statusButtonName(text: string): RegExp {
  return new RegExp(`^All statuses: ${escapePattern(text)}$`, "u");
}

function statusLabelPattern(text: string, status: string): RegExp {
  return new RegExp(
    String.raw`"Choose outcome: ${escapePattern(text)}\. Status: ${escapePattern(status)}(?: · Unplanned)?"`,
    "u",
  );
}

export async function assertStatus(item: WorkItem, status: string): Promise<void> {
  const { column, text, parent = ACTIVITY } = item;
  // A Next week plan has no status control: it is only ever Planned there, and
  // any other status is read back in the editor instead.
  if (column === "Next week") {
    assert.equal(status, "Planned", "Next week plans carry no status control");
    const block = await weekBlock(column, text, parent);
    assert.equal(
      block.includes(`Status of ${text}`) ||
        block.includes(`Choose outcome: ${text}`) ||
        block.includes(`All statuses: ${text}`) ||
        block.includes(`Mark done: ${text}`),
      false,
      "A Next week plan shows no status control",
    );
    return;
  }
  const group = await weekGroup(column, text, parent);
  assert.equal(refsByRole(group, "button", statusButtonName(text)).length, 1);
  const quick = refsByRole(group, "button", `Mark done: ${text}`);
  if (quick.length === 0) assert.match(group.snapshot, statusLabelPattern(text, status));
  else {
    assert.equal(quick.length, 1);
    const ref = quick.at(0);
    assert(ref);
    assert.equal(await getAttr(ref, "aria-description"), status);
  }
}

export async function waitStatus(item: WorkItem<Week>, status: string): Promise<void> {
  const { column, text, parent = ACTIVITY } = item;
  const quickLabel = JSON.stringify(`Mark done: ${text}`);
  const menuLabel = statusLabelPattern(text, status).toString();
  await command([
    "wait",
    "--fn",
    `Array.from(document.querySelectorAll("button")).some(button => {
       const label = button.getAttribute("aria-label");
       if (label === ${quickLabel}) return button.getAttribute("aria-description") === ${JSON.stringify(status)};
       return ${menuLabel}.test(JSON.stringify(label));
    })`,
  ]);
  await assertStatus({ column, text, parent }, status);
}

// Every record is one "<text>: Edit text, <week>" line, in either week; a ranked
// one names its priority after the text. A Next week plan has no status icon,
// so this is what rules out a duplicate there.
export async function recordCount(text: string): Promise<number> {
  return refsByRole(
    await snapshot(),
    "button",
    new RegExp(String.raw`^${escapePattern(text)}(?:, Priority \d+)?: Edit text, `, "u"),
  ).length;
}

export async function statusButtonCount(text: string): Promise<number> {
  return refsByRole(await snapshot(), "button", statusButtonName(text)).length;
}

// The status menu spells the pause choice with an ellipsis (it asks a reason).
export async function chooseStatus(item: WorkItem<Week>, status: string): Promise<void> {
  const { column, text, parent = ACTIVITY } = item;
  await clickRef(await weekControl({ column, text, parent }, "button", statusButtonName(text)));
  await clickRole("menuitem", status === "Paused" ? "Paused…" : status);
}

// The prior-plan rail repeats "Done", so outcome choices are taken from the form.
export const RESOLVE_PLAN_FORM: Scope = { role: "form", name: "Resolve plan" };

export const RECORD_POPOVER: Scope = { role: "dialog", name: "Item" };

// The separate Edit details action opens the record's editing popover.
export async function openRecord(
  week: Week,
  text: string,
  parent: string = ACTIVITY,
): Promise<void> {
  const trigger = await weekControl(
    { column: week, text, parent },
    "button",
    `Edit details: ${text}`,
  );
  // A long description can place the compact, absolute detail action beyond
  // the viewport. Center the actual action before opening the Record panel.
  await centerControl(trigger);
  await clickRef(trigger);
  await waitScope(RECORD_POPOVER);
}

interface RecordSurfaceGeometry {
  viewport: { width: number; height: number };
  stickyOffset: number | null;
  count: number;
  isPopover: boolean;
  rect: { left: number; top: number; right: number; bottom: number } | null;
  content: {
    scrollHeight: number;
    clientHeight: number;
    overflowY: string;
  } | null;
  hit: { inDialog: boolean } | null;
  fields: { name: string; length: number }[];
  actions: string[];
}

// The popover starts below the sticky toolbar, stays fully inside the viewport,
// and its centre takes the hit test.
function assertRecordWithinViewport(label: string, value: RecordSurfaceGeometry): void {
  assert.ok(value.rect, `${label}: missing Record dialog rect`);
  // The browser command serializes a non-finite offset as JSON null.
  assert.ok(
    value.stickyOffset !== null && Number.isFinite(value.stickyOffset),
    `${label}: invalid sticky toolbar offset`,
  );
  assert.ok(
    value.rect.left >= 0 && value.rect.top + 2 >= value.stickyOffset,
    `${label}: dialog starts outside viewport: ${JSON.stringify(value.rect)}`,
  );
  assert.ok(
    value.rect.right <= value.viewport.width && value.rect.bottom <= value.viewport.height,
    `${label}: dialog exceeds ${value.viewport.width}×${value.viewport.height}: ${JSON.stringify(value.rect)}`,
  );
  assert.equal(
    value.hit?.inDialog,
    true,
    `${label}: dialog center is obscured: ${JSON.stringify(value.hit)}`,
  );
}

const ITEM_TEXT_MAX_LENGTH = 500;

// Both editor actions are offered, the panel scrolls, and both 500-character
// fields are present with their expected scroll state.
function assertRecordActionsAndFields(
  label: string,
  value: RecordSurfaceGeometry,
  expectScroll: boolean | undefined,
): void {
  assert.ok(value.actions.includes(MORE_DETAILS), `${label}: More details unavailable`);
  assert.ok(value.actions.includes("Cancel"), `${label}: Cancel unavailable`);
  assert.ok(value.content, `${label}: missing scroll container`);
  assert.equal(value.content.overflowY, "auto", `${label}: panel cannot scroll`);
  if (expectScroll !== undefined)
    assert.equal(
      value.content.scrollHeight > value.content.clientHeight,
      expectScroll,
      `${label}: unexpected panel scroll geometry`,
    );
  assert.ok(
    value.fields.some(
      (field) => field.name === "Item text" && field.length === ITEM_TEXT_MAX_LENGTH,
    ) && value.fields.filter((field) => field.length === ITEM_TEXT_MAX_LENGTH).length >= 2,
    `${label}: expected both 500-character fields: ${JSON.stringify(value.fields)}`,
  );
}

export async function assertRecordSurfaceGeometry(
  label: string,
  expectScroll?: boolean,
): Promise<void> {
  const geometry = await command(["eval", RECORD_GEOMETRY_SCRIPT]);
  const value = geometry.result as RecordSurfaceGeometry;
  assert.equal(value.count, 1, `${label}: expected one Record dialog`);
  assert.equal(value.isPopover, true, `${label}: expected desktop Record popover`);
  assertRecordWithinViewport(label, value);
  assertRecordActionsAndFields(label, value, expectScroll);
}

export async function assertRecordControlReachable(
  name: "More details" | "Cancel",
  label: string,
): Promise<void> {
  const ref = await namedRef("button", name, RECORD_POPOVER);
  await centerControl(ref);
  const result = await command([
    "eval",
    `(() => {
      const button = Array.from(document.querySelectorAll('[role="dialog"][aria-label="Item"] button')).find(node => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === ${JSON.stringify(name)});
      const rect = button?.getBoundingClientRect();
      const target = rect && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      const stickyOffset = ${STICKY_OFFSET_PX_SCRIPT};
      return { rect, visible: !!rect && rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth && rect.top + 2 >= stickyOffset && rect.bottom <= innerHeight, hit: !!button && !!target && button.contains(target) };
    })()`,
  ]);
  const value = result.result as { visible: boolean; hit: boolean } | null;
  assert.equal(
    value?.visible && value.hit,
    true,
    `${label}: ${name} is not reachable: ${JSON.stringify(result.result)}`,
  );
}

export async function itemAction(item: WorkItem<Week>, action: ItemAction): Promise<void> {
  const { column, text, parent = ACTIVITY } = item;
  if (action === "Resolve plan") {
    // The terminal outcome is the last entry of the status menu.
    await clickRef(await weekControl({ column, text, parent }, "button", statusButtonName(text)));
    await clickRole("menuitem", "Won’t do…");
    return;
  }
  await openRecord(column, text, parent);
  // Keyboard activation: the popover of a 500-character record can extend past
  // the viewport, where a pointer click cannot reach its actions.
  await command(["focus", await namedRef("button", action, RECORD_POPOVER)]);
  await command(["press", "Enter"]);
}

// Week moves are direct actions on the item row.
export async function quickMove(
  column: Week,
  text: string,
  parent: string = ACTIVITY,
): Promise<void> {
  await itemAction(
    { column, text, parent },
    column === "This week" ? "Move to next week" : "Move to this week",
  );
}

export async function openEditor(
  week: Week,
  text: string,
  parent: string = ACTIVITY,
): Promise<void> {
  await itemAction({ column: week, text, parent }, MORE_DETAILS);
  await waitScope({ role: "dialog", name: "Edit item" });
  await waitScope({ role: "form", name: `${week} update for ${parent}` });
}

export async function continueToCanonicalEditor(
  week: Week,
  parent: string = ACTIVITY,
): Promise<void> {
  await clickRef(await namedRef("button", MORE_DETAILS, RECORD_POPOVER));
  await waitScope({ role: "dialog", name: "Edit item" });
  await waitScope({ role: "form", name: `${week} update for ${parent}` });
}
