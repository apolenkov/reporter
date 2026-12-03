import assert from "node:assert/strict";
import { test } from "node:test";

import { shortItemLabel } from "../../apps/web/src/shared/lib/format/short-label.js";
import { prepareE2eData } from "../setup/reset.js";
import { openLeadReport } from "./access.js";
import {
  type BrowserSnapshot,
  command,
  fill,
  findRole,
  getAttr,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { assertFocused, centerControl } from "./focus.js";
import {
  entryLabel,
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
  openEntry,
  roleText,
  saveDraft,
  type Scope,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import {
  RECORD_GEOMETRY_SCRIPT,
  STICKY_OFFSET_PX_SCRIPT,
} from "./record-geometry.js";

registerE2eHooks();

type Week = "This week" | "Next week";
// "Planned last week" is a prior commitment still awaiting its verdict: a named
// group inside the This week cell of the work item's row.
type Column = Week | "Last week" | "Planned last week";
type ItemAction =
  "More details" | "Resolve plan" | "Move to next week" | "Move to this week";

const ACTIVITY = LEAD_FORM_FIXTURE.activityName;
const PRODUCT = LEAD_FORM_FIXTURE.productName;
const PREVIOUS_TEXT = LEAD_FORM_FIXTURE.previousText;
const LONG_UPDATE =
  "E2E long activity update verifies that the complete description remains available after collapsing and expanding the overview preview without writing data";
const EXTRA_UPDATES = [
  LONG_UPDATE,
  "E2E additional activity update alpha",
  "E2E additional activity update beta",
] as const;
const STATUS_CHOICES = ["In progress", "Paused", "Postponed", "Done"] as const;
const ITEM_LIMIT_MESSAGE = "This section has reached its item limit.";
const REGISTER_NAME = "Open work from earlier periods";
const REGISTER = `section[aria-label="${REGISTER_NAME}"]`;
const OPEN_ITEMS_SUMMARY = /^\d+ earlier open items?$/u;
const TERMINAL_SUMMARY = /^Completed and cancelled work \(\d+\)$/u;
const HEALTH = 'section[aria-label="Report health"]';
const HEALTH_SUMMARY =
  /^Report health · \d+ of \d+ blocked · \d+ of \d+ at risk · \d+ of \d+ missing status$/u;

async function namedBlock(role: string, name: string): Promise<string> {
  return scopeSnapshot(await snapshot(), role, name).snapshot;
}

function roleNames(data: BrowserSnapshot, role: string) {
  return JSON.stringify(
    scopeSnapshots(data, role).map((scope) => scope.snapshot.split("\n")[0]),
  );
}

function buttonNames(block: string): string[] {
  return Array.from(
    block.matchAll(/- button "((?:\\.|[^"\\])*)"/gu),
    (match) => match[1] ?? "",
  );
}

function escapePattern(text: string): string {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
}

async function namedRef(
  role: string,
  name: string | RegExp,
  scope?: Scope,
): Promise<string> {
  const observed = await snapshot();
  const data = scope
    ? scopeSnapshot(observed, scope.role, scope.name)
    : observed;
  const refs = refsByRole(data, role, name);
  assert.equal(
    refs.length,
    1,
    `${role}: ${String(name)}; names seen: ${roleNames(data, role)}`,
  );
  const ref = refs[0];
  assert.ok(ref);
  return ref;
}

// Centre the control before clicking: at the viewport edge the fixed completion
// cluster covers it and agent-browser refuses to click through.
async function clickRef(ref: string): Promise<void> {
  await command(["scrollintoview", ref]);
  await command(["click", ref]);
}

async function clickRole(role: string, name: string): Promise<void> {
  await clickRef(await namedRef(role, name));
}

// Closing the modal form leaves the record's editing popover open; it is
// dismissed here unless a discard confirmation is still pending.
async function cancelUpdate(week: Week, parent: string = ACTIVITY) {
  const form = { role: "form", name: `${week} update for ${parent}` };
  // A tall form (long text and next step) leaves Cancel below the fold.
  const cancel = await namedRef("button", "Cancel", form);
  await centerControl(cancel);
  await command(["click", cancel]);
  const settled = await waitSnapshot(
    (data) =>
      scopeCount(data, form.role, form.name) === 0 ||
      scopeCount(data, "alertdialog", "Discard changes?") === 1,
    "Expected the form to close or ask to discard",
  );
  if (scopeCount(settled, "alertdialog", "Discard changes?") === 0)
    await closeRecordPopover();
}

async function closeRecordPopover(): Promise<void> {
  if (scopeCount(await snapshot(), RECORD_POPOVER.role, "Record") === 0) return;
  // Keyboard activation: the popover of a 500-character record is taller than
  // the viewport, so a pointer cannot reach its Cancel button.
  await command(["focus", await namedRef("button", "Cancel", RECORD_POPOVER)]);
  await command(["press", "Enter"]);
  await waitClosed(RECORD_POPOVER);
}

async function discardChanges() {
  const scope = { role: "alertdialog", name: "Discard changes?" };
  await waitScope(scope);
  await clickRef(await namedRef("button", "Discard", scope));
  await waitClosed(scope);
  await closeRecordPopover();
}

async function expandUnit(
  parent: string = ACTIVITY,
  kind = "Activity",
): Promise<void> {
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

function weekGroups(
  data: BrowserSnapshot,
  column: Column,
  text: string,
  parent: string,
): BrowserSnapshot[] {
  const kind = parent === ACTIVITY ? "Activity" : "Product";
  const article = scopeSnapshot(data, "article", `${kind} ${parent}`);
  return scopeSnapshots(article, "group", columnName(column)).filter((group) =>
    group.snapshot.includes(text),
  );
}

// The one column group of a unit that holds this text, with its element refs.
async function weekGroup(
  column: Column,
  text: string,
  parent: string = ACTIVITY,
): Promise<BrowserSnapshot> {
  await expandUnit(parent, parent === ACTIVITY ? "Activity" : "Product");
  const matching = weekGroups(await snapshot(), column, text, parent);
  assert.equal(matching.length, 1, `${column}: ${text}`);
  const group = matching[0];
  assert.ok(group);
  return group;
}

async function weekBlock(
  column: Column,
  text: string,
  parent: string = ACTIVITY,
): Promise<string> {
  return (await weekGroup(column, text, parent)).snapshot;
}

// Names repeat across columns, so every item control is taken from its column.
async function weekControl(
  column: Column,
  text: string,
  role: string,
  name: string | RegExp,
  parent: string = ACTIVITY,
): Promise<string> {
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

function columnBlocks(article: string, week: Column) {
  return scopeSnapshots(
    { snapshot: article, refs: {} },
    "group",
    columnName(week),
  ).map((group) => group.snapshot);
}

async function assertPlacement(week: Week, text: string): Promise<void> {
  await weekBlock(week, text);
  const article = await namedBlock("article", `Activity ${ACTIVITY}`);
  for (const candidate of ["This week", "Next week"] as const) {
    assert.equal(
      columnBlocks(article, candidate).filter((group) => group.includes(text))
        .length,
      candidate === week ? 1 : 0,
    );
  }
}

// The status icon's accessible name is the item's only status text at rest.
function statusButtonName(text: string): RegExp {
  return new RegExp(
    String.raw`^Choose outcome: ${escapePattern(text)}\. Status: `,
    "u",
  );
}

function statusLabelPattern(text: string, status: string): RegExp {
  return new RegExp(
    String.raw`"Choose outcome: ${escapePattern(text)}\. Status: ${escapePattern(status)}(?: · Unplanned)?"`,
    "u",
  );
}

async function assertStatus(
  column: Column,
  text: string,
  status: string,
  parent: string = ACTIVITY,
): Promise<void> {
  // A Next week plan has no status control: it is only ever Planned there, and
  // any other status is read back in the editor instead.
  if (column === "Next week") {
    assert.equal(status, "Planned", "Next week plans carry no status control");
    const block = await weekBlock(column, text, parent);
    assert.equal(
      block.includes(`Status of ${text}`) ||
        block.includes(`Choose outcome: ${text}`),
      false,
      "A Next week plan shows no status control",
    );
    return;
  }
  assert.match(
    await weekBlock(column, text, parent),
    statusLabelPattern(text, status),
  );
}

async function waitStatus(
  column: Week,
  text: string,
  status: string,
  parent: string = ACTIVITY,
): Promise<void> {
  const label = statusLabelPattern(text, status);
  await waitSnapshot(
    (data) =>
      weekGroups(data, column, text, parent).some((group) =>
        label.test(group.snapshot),
      ),
    `Expected ${column} status ${status}: ${text}`,
  );
}

// Every record is one "Edit text" line, in either week; a Next week plan has no
// status icon, so this is what rules out a duplicate there.
async function recordCount(text: string): Promise<number> {
  return refsByRole(
    await snapshot(),
    "button",
    new RegExp(`^Edit text: ${escapePattern(text)}, `, "u"),
  ).length;
}

async function statusButtonCount(text: string): Promise<number> {
  return refsByRole(await snapshot(), "button", statusButtonName(text)).length;
}

// The status menu spells the pause choice with an ellipsis (it asks a reason).
async function chooseStatus(
  column: Week,
  text: string,
  status: string,
  parent: string = ACTIVITY,
): Promise<void> {
  await clickRef(
    await weekControl(column, text, "button", statusButtonName(text), parent),
  );
  await clickRole("menuitem", status === "Paused" ? "Paused…" : status);
}

// The prior-plan rail repeats "Done", so outcome choices are taken from the form.
const RESOLVE_PLAN_FORM: Scope = { role: "form", name: "Resolve plan" };
const RECORD_POPOVER: Scope = { role: "dialog", name: "Record" };

// The separate Edit details action opens the record's editing popover.
async function openRecord(
  week: Week,
  text: string,
  parent: string = ACTIVITY,
): Promise<void> {
  const trigger = await weekControl(
    week,
    text,
    "button",
    `Edit details: ${text}`,
    parent,
  );
  // A long description can place the compact, absolute detail action beyond
  // the viewport. Center the actual action before opening the Record panel.
  await centerControl(trigger);
  await clickRef(trigger);
  await waitScope(RECORD_POPOVER);
}

async function assertRecordSurfaceGeometry(
  label: string,
  expectScroll?: boolean,
): Promise<void> {
  const geometry = await command(["eval", RECORD_GEOMETRY_SCRIPT]);
  const value = geometry.result as {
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
  };
  assert.equal(value.count, 1, `${label}: expected one Record dialog`);
  assert.equal(
    value.isPopover,
    true,
    `${label}: expected desktop Record popover`,
  );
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
    value.rect.right <= value.viewport.width &&
      value.rect.bottom <= value.viewport.height,
    `${label}: dialog exceeds ${value.viewport.width}×${value.viewport.height}: ${JSON.stringify(value.rect)}`,
  );
  assert.equal(
    value.hit?.inDialog,
    true,
    `${label}: dialog center is obscured: ${JSON.stringify(value.hit)}`,
  );
  assert.ok(
    value.actions.includes("More details"),
    `${label}: More details unavailable`,
  );
  assert.ok(value.actions.includes("Cancel"), `${label}: Cancel unavailable`);
  assert.ok(value.content, `${label}: missing scroll container`);
  assert.equal(
    value.content.overflowY,
    "auto",
    `${label}: panel cannot scroll`,
  );
  if (expectScroll !== undefined)
    assert.equal(
      value.content.scrollHeight > value.content.clientHeight,
      expectScroll,
      `${label}: unexpected panel scroll geometry`,
    );
  assert.ok(
    value.fields.some(
      (field) => field.name === "Record text" && field.length === 500,
    ) && value.fields.filter((field) => field.length === 500).length >= 2,
    `${label}: expected both 500-character fields: ${JSON.stringify(value.fields)}`,
  );
}

async function assertRecordControlReachable(
  name: "More details" | "Cancel",
  label: string,
): Promise<void> {
  const ref = await namedRef("button", name, RECORD_POPOVER);
  await centerControl(ref);
  const result = await command([
    "eval",
    `(() => {
      const button = Array.from(document.querySelectorAll('[role="dialog"][aria-label="Record"] button')).find(node => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === ${JSON.stringify(name)});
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

async function itemAction(
  column: Week,
  text: string,
  action: ItemAction,
  parent: string = ACTIVITY,
): Promise<void> {
  if (action === "Resolve plan") {
    // The terminal outcome is the last entry of the status menu.
    await clickRef(
      await weekControl(column, text, "button", statusButtonName(text), parent),
    );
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
async function quickMove(
  column: Week,
  text: string,
  parent: string = ACTIVITY,
): Promise<void> {
  await itemAction(
    column,
    text,
    column === "This week" ? "Move to next week" : "Move to this week",
    parent,
  );
}

async function openEditor(week: Week, text: string, parent: string = ACTIVITY) {
  await itemAction(week, text, "More details", parent);
  await waitScope({ role: "dialog", name: "Edit item" });
  await waitScope({ role: "form", name: `${week} update for ${parent}` });
}

async function continueToCanonicalEditor(
  week: Week,
  parent: string = ACTIVITY,
): Promise<void> {
  await clickRef(await namedRef("button", "More details", RECORD_POPOVER));
  await waitScope({ role: "dialog", name: "Edit item" });
  await waitScope({ role: "form", name: `${week} update for ${parent}` });
}

async function saveUpdate(
  week: Week,
  parent: string = ACTIVITY,
): Promise<void> {
  await clickRole("button", "Save");
  await waitClosed({ role: "form", name: `${week} update for ${parent}` });
  await saveDraft();
}

// Typing in a unit's entry line opens the short, non-modal contextual form.
function addForm(week: Week, parent: string = ACTIVITY): Scope {
  return {
    role: "form",
    name: `Add item for ${parent}, ${week === "This week" ? "current" : "next"} week`,
  };
}

async function startActivity(
  text: string,
  week: Week = "This week",
  parent: string = ACTIVITY,
) {
  const entry = week === "This week" ? "current" : "next";
  await openEntry(parent, entry);
  await command([
    "fill",
    await namedRef("textbox", entryLabel(parent, entry)),
    text,
  ]);
  await waitScope(addForm(week, parent));
}

async function addActivity(
  text: string,
  week: Week = "This week",
  parent: string = ACTIVITY,
) {
  await startActivity(text, week, parent);
  const form = addForm(week, parent);
  await clickRef(await namedRef("button", "Save", form));
  await waitClosed(form);
  await saveDraft();
}

// A new This week entry is saved as Done (lead-contextual-quick-entry); the
// flows that need open work first move it to In progress.
async function addInProgress(text: string, week: Week = "This week") {
  await addActivity(text, week);
  await chooseStatus("This week", text, "In progress");
  await waitStatus("This week", text, "In progress");
  await saveDraft();
}

async function pressSaveShortcut(label: string): Promise<void> {
  // Focus rather than click: a 500-character field can sit outside the viewport.
  await command(["focus", await namedRef("textbox", label)]);
  await command([
    "press",
    process.platform === "darwin" ? "Meta+Enter" : "Control+Enter",
  ]);
}

async function value(name: string): Promise<unknown> {
  const data = await command(["get", "value", await namedRef("textbox", name)]);
  return data.value;
}

async function stageChecked(name: string): Promise<boolean> {
  const data = await command([
    "is",
    "checked",
    await namedRef("checkbox", name),
  ]);
  assert.ok(typeof data.checked === "boolean");
  return data.checked;
}

async function selectedParent(): Promise<string> {
  const data = await command([
    "get",
    "value",
    await namedRef("combobox", "Parent"),
  ]);
  assert.ok(typeof data.value === "string");
  return data.value;
}

async function waitPlanFailure(name: "Resolve plan" | "Restore plan") {
  await waitText("Failed to fetch");
  const form = scopeSnapshot(await snapshot(), "form", name);
  assert.equal(scopeCount(form, "alert"), 1);
  assert.ok(form.snapshot.includes("Failed to fetch"));
  return form.snapshot;
}

async function fillOutcomeBoundary(label: string, prefix: string) {
  await waitText(label);
  assert.equal(
    await getAttr(await namedRef("textbox", label), "maxlength"),
    "500",
  );
  const boundary = prefix.padEnd(500, "x");
  await fill(label, `${boundary}x`);
  assert.equal(await value(label), boundary);
  return boundary;
}

async function writeCount(procedure?: string): Promise<number> {
  const data = await command(["network", "requests"]);
  assert.ok(Array.isArray(data.requests));
  return data.requests.filter((entry: unknown) => {
    assert.ok(typeof entry === "object" && entry !== null);
    assert.ok("method" in entry && "url" in entry);
    assert.ok(typeof entry.url === "string");
    return (
      entry.method === "POST" &&
      entry.url.includes("/trpc/") &&
      (procedure === undefined || entry.url.includes(procedure))
    );
  }).length;
}

async function historyText(reportId: string): Promise<string> {
  await open(`/reporter/report/${reportId}?mode=overview`);
  await waitText("My Report");
  await waitText("Status overview");
  return roleText("region", "Status overview");
}

async function reloadOverview(): Promise<void> {
  await reload();
  await waitText("My Report");
  await waitText("Status overview");
}

interface DisclosureState {
  readonly open: boolean;
  readonly name: string;
}

function isDisclosureState(value: unknown): value is DisclosureState {
  return (
    typeof value === "object" &&
    value !== null &&
    "open" in value &&
    typeof value.open === "boolean" &&
    "name" in value &&
    typeof value.name === "string"
  );
}

function disclosureQuery(scope: string, pattern: RegExp, result: string) {
  return String.raw`(() => {
    const pattern = new RegExp(${JSON.stringify(pattern.source)}, ${JSON.stringify(pattern.flags)});
    const found = Array.from(document.querySelectorAll(${JSON.stringify(`${scope} details`)}))
      .map((details) => ({ details, name: (details.querySelector(':scope > summary')?.textContent ?? '').replace(/\s+/g, ' ').trim() }))
      .find((entry) => pattern.test(entry.name));
    return ${result};
  })()`;
}

// Opens a collapsed <details> through its summary; false when none is rendered.
async function expandDisclosure(
  scope: string,
  pattern: RegExp,
): Promise<boolean> {
  const state = (
    await command([
      "eval",
      disclosureQuery(
        scope,
        pattern,
        "found === undefined ? null : { open: found.details.open, name: found.name }",
      ),
    ])
  ).result;
  if (state === null) return false;
  assert.ok(isDisclosureState(state), "Unexpected disclosure state");
  if (!state.open) {
    await findRole("DisclosureTriangle", state.name, "click");
    await command([
      "wait",
      "--fn",
      disclosureQuery(
        scope,
        pattern,
        "found !== undefined && found.details.open",
      ),
    ]);
  }
  return true;
}

async function expandHealth(): Promise<void> {
  assert.ok(
    await expandDisclosure(HEALTH, HEALTH_SUMMARY),
    "Report health summary",
  );
}

// The register stays out of the tree until the registry finishes loading.
async function waitOpenWork(): Promise<void> {
  await command([
    "wait",
    "--fn",
    `document.querySelector(${JSON.stringify(REGISTER)})?.getAttribute('aria-busy') === 'false'`,
  ]);
}

// Open work is one collapsed line; its rows exist only once it is expanded.
async function expandOpenWork(): Promise<void> {
  await waitOpenWork();
  await expandDisclosure(REGISTER, OPEN_ITEMS_SUMMARY);
  await expandDisclosure(REGISTER, TERMINAL_SUMMARY);
}

async function openWorkRow(text: string) {
  await expandOpenWork();
  const register = scopeSnapshot(await snapshot(), "region", REGISTER_NAME);
  const matches = scopeSnapshots(register, "listitem").filter((row) =>
    row.snapshot.includes(text),
  );
  assert.equal(matches.length, 1, `Open work: ${text}`);
  const row = matches[0];
  assert.ok(row);
  return row;
}

async function assertNotInRegister(text: string): Promise<void> {
  await expandOpenWork();
  assert.ok(!(await namedBlock("region", REGISTER_NAME)).includes(text));
}

// The register suffixes each action name with the occurrence's period range,
// which differs per fixture row, so match the stable prefix only.
function openWorkActionName(action: string, text: string): RegExp {
  const prefix = `${action}: ${shortItemLabel(text)}, `;
  return new RegExp(`^${escapePattern(prefix)}`);
}

async function openWorkOutcome(text: string, action: string): Promise<void> {
  const row = await openWorkRow(text);
  const refs = refsByRole(row, "button", openWorkActionName(action, text));
  assert.equal(
    refs.length,
    1,
    `${action}; names seen: ${roleNames(row, "button")}`,
  );
  const ref = refs[0];
  assert.ok(ref);
  await clickRef(ref);
  await waitText("Resolve plan");
}

async function recoverWork(
  text: string,
  action: string,
  outcome: "Continue" | "Plan next",
) {
  await openWorkOutcome(text, action);
  await clickRole("button", outcome);
  const recovered = `${text} recovered`;
  await fill(
    outcome === "Continue" ? "This period's update" : "Next-period commitment",
    recovered,
  );
  await clickRole("button", "Save outcome");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertNotInRegister(text);
  const active = await weekBlock(
    outcome === "Continue" ? "This week" : "Next week",
    recovered,
  );
  assert.ok(active.includes(recovered));
  await assertStatus(
    outcome === "Continue" ? "This week" : "Next week",
    recovered,
    outcome === "Continue" ? "In progress" : "Planned",
  );
}

void test("Overview shows product and activity lineage in all three weeks", async () => {
  await openLeadReport();
  await waitText("Project activities");
  const headings = await snapshot();
  assert.equal(scopeCount(headings, "heading", "Products"), 1);
  assert.equal(scopeCount(headings, "heading", "Project activities"), 1);
  assert.ok(
    (
      await weekBlock(
        "Planned last week",
        LEAD_FORM_FIXTURE.previousText,
        PRODUCT,
      )
    ).includes(LEAD_FORM_FIXTURE.previousText),
  );
  // Owned stages sit on the item as stage icons (lead-status-overview-actions).
  assert.match(
    await weekBlock("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT),
    /image "Stage: Development"/u,
  );
  assert.ok(
    (
      await weekBlock("Next week", LEAD_FORM_FIXTURE.nextText, PRODUCT)
    ).includes(LEAD_FORM_FIXTURE.nextText),
  );
  const activity = await namedBlock("article", `Activity ${ACTIVITY}`);
  assert.ok(activity.includes("Products:"));
  assert.ok(activity.includes("No item"));
  assert.ok(!activity.includes("owned stages"));
});

void test("items rest as a status icon, text and stage badge", async () => {
  await openLeadReport();
  await waitText("Project activities");
  const text = LEAD_FORM_FIXTURE.currentText;
  const current = await weekGroup("This week", text, PRODUCT);
  const names = buttonNames(current.snapshot);
  // The edit-details icon remains in the accessibility tree and tab order,
  // while CSS keeps it visually hidden until the row receives focus or hover.
  for (const prefix of [
    "Choose outcome: ",
    "Edit text: ",
    "Edit details: ",
    "Discussion: ",
  ])
    assert.equal(
      names.filter((name) => name.startsWith(prefix)).length,
      1,
      `${prefix}; buttons seen: ${names.join(" | ")}`,
    );
  assert.equal(
    names.length,
    4,
    `Unexpected buttons at rest: ${names.join(" | ")}`,
  );
  const editAction = await command([
    "eval",
    `(() => {
      const row = [...document.querySelectorAll('[data-overview-item-preview]')].find(candidate => candidate.querySelector('[aria-label=${JSON.stringify(`Edit text: ${LEAD_FORM_FIXTURE.currentText}, This week`)}]'));
      const action = row?.querySelector('[data-overview-detail-action]');
      if (!action) return 'missing';
      const opacity = getComputedStyle(action).opacity;
      return matchMedia('(pointer: fine) and (hover: hover)').matches ? opacity : opacity === '1' && getComputedStyle(action).position === 'static' ? 'touch visible' : 'touch hidden';
    })()`,
  ]);
  assert.ok(editAction.result === "0" || editAction.result === "touch visible");
  assert.match(current.snapshot, /image "Stage: Development"/u);
  assert.equal(
    refsByRole(await snapshot(), "button", /^Update progress/u).length,
    0,
  );
  // A prior commitment awaiting its verdict shows a question mark, never a
  // status control: only the verdict rail answers it.
  const previous = await weekBlock("Planned last week", PREVIOUS_TEXT, PRODUCT);
  assert.match(previous, /group "How did it go\? /u);
  assert.ok(
    !buttonNames(previous).some((name) => name.startsWith("Choose outcome: ")),
  );
});

void test("expanded units show every row and long updates stay in full", async () => {
  await openLeadReport();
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
  const name = `Edit text: ${LONG_UPDATE}, This week`;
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
  assert.equal(
    layout.result,
    true,
    "The complete update must fit in the record title",
  );
  assert.equal(
    refsByRole(await snapshot(), "button", /^Show (?:full update|less): /u)
      .length,
    0,
  );
  assert.equal(await writeCount(), before);
});

void test("report health is one summary line that expands on demand", async () => {
  await openLeadReport();
  await waitText("Project activities");
  const collapsed = scopeSnapshot(await snapshot(), "region", "Report health");
  assert.equal(scopeCount(collapsed, "DisclosureTriangle", HEALTH_SUMMARY), 1);
  assert.equal(
    refsByRole(collapsed, "button", /^Inspect health for /u).length,
    0,
  );
  await expandHealth();
  const expanded = scopeSnapshot(await snapshot(), "region", "Report health");
  assert.equal(
    refsByRole(expanded, "button", `Inspect health for ${PRODUCT}`).length,
    1,
  );
});

void test("the item dialog preserves pending input and makes health inspection modal", async () => {
  await openLeadReport();
  await expandHealth();
  const pulse = `Inspect health for ${PRODUCT}`;
  await namedRef("button", pulse);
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
  assert.equal(refsByRole(await snapshot(), "button", pulse).length, 0);
  assert.equal(await value("Description *"), pending);
  await cancelUpdate("This week", PRODUCT);
  await discardChanges();
  await waitClosed({ role: "dialog", name: "Edit item" });
  assert.equal(await writeCount(), before);
  await reloadOverview();
  assert.ok(
    (
      await weekBlock("This week", LEAD_FORM_FIXTURE.currentText, PRODUCT)
    ).includes(LEAD_FORM_FIXTURE.currentText),
  );
  assert.ok(!(await snapshot()).snapshot.includes(pending));
});

void test("health inspection without an item dialog restores focus without writes", async () => {
  await openLeadReport();
  const before = await writeCount();
  await expandHealth();
  const pulse = `Inspect health for ${PRODUCT}`;
  const detailLabel = `Health details for ${PRODUCT}`;
  await clickRole("button", pulse);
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
  await clickRole("button", "Close health details");
  assert.equal(
    (
      await command([
        "eval",
        "document.activeElement?.getAttribute('aria-label')",
      ])
    ).result,
    pulse,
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
    (await command(["eval", "document.activeElement?.textContent?.trim()"]))
      .result,
    PRODUCT,
  );
  assert.equal(await writeCount(), before);
});

void test("activity health stays stage-free and historical health stays read-only", async () => {
  await openLeadReport();
  const before = await writeCount();
  const product = await roleText("article", `Product ${PRODUCT}`);
  await clickRole("button", ACTIVITY);
  const data = await snapshot();
  const detail = scopeSnapshot(
    data,
    "region",
    `Health details for ${ACTIVITY}`,
  );
  assert.ok(
    detail.snapshot.includes(
      "Activity health is independent of linked products.",
    ),
  );
  assert.equal(scopeCount(detail, "list", `All stages for ${ACTIVITY}`), 0);
  await clickRole("button", "Close health details");
  assert.equal(await roleText("article", `Product ${PRODUCT}`), product);
  await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await clickRole("button", PRODUCT);
  const historical = await namedBlock(
    "region",
    `Health details for ${PRODUCT}`,
  );
  assert.ok(historical.includes("Read-only inspection."));
  assert.doesNotMatch(historical, /- (?:textbox|checkbox|radio|combobox)\b/u);
  await clickRole("button", "Close health details");
  assert.equal(await writeCount(), before);
});

for (const [width, height] of [
  [1280, 900],
  [375, 812],
] as const) {
  void test(`cancelling an entry restores visible focus at ${width}×${height}`, async () => {
    await openLeadReport();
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

void test("the item editor saves current and next week through the canonical form", async () => {
  await openLeadReport();
  for (const week of ["This week", "Next week"] as const) {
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
    if (week === "This week") await assertStatus(week, updated, "In progress");
    assert.equal(stored.includes("Unplanned"), week === "This week");
    await openEditor(week, updated);
    assert.equal(await value("Description *"), updated);
    if (week === "This week")
      assert.equal(
        await getAttr(await namedRef("button", "In progress"), "aria-pressed"),
        "true",
      );
    else
      assert.equal(
        refsByRole(await snapshot(), "button", "In progress").length,
        0,
      );
    await cancelUpdate(week);
    await waitClosed({ role: "form", name: `${week} update for ${ACTIVITY}` });
  }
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
  const text = "E2E reversible week placement";
  await addInProgress(text);
  await itemAction("This week", text, "More details");
  await clickRole("radio", "Next week");
  await fill("Description *", `${text} discarded`);
  await command(["press", "Escape"]);
  await discardChanges();
  await reloadOverview();
  assert.ok((await weekBlock("This week", text)).includes(text));
  await itemAction("This week", text, "More details");
  await clickRole("radio", "Next week");
  await namedBlock("form", `Next week update for ${ACTIVITY}`);
  await saveUpdate("Next week");
  await reloadOverview();
  await assertPlacement("Next week", text);
  await itemAction("Next week", text, "Move to this week");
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
  await itemAction("This week", text, "Move to next week");
  await waitText("Moved to Next week.");
  assert.equal(scopeCount(await snapshot(), "dialog", "Edit item"), 0);
  await saveDraft();
  await reloadOverview();
  await assertPlacement("Next week", text);
  assert.equal(await recordCount(text), 1);
});

void test("Edit details changes the parent and persists its owned stage", async () => {
  await openLeadReport();
  const text = "E2E canonical parent placement";
  await addActivity(text);
  await itemAction("This week", text, "More details");
  await findRole("DisclosureTriangle", "Edit details", "click");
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
  const row = await weekBlock(
    "This week",
    text,
    LEAD_FORM_FIXTURE.singleStageProductName,
  );
  assert.ok(row.includes(LEAD_FORM_FIXTURE.singleStageName));
  assert.ok(
    !(await namedBlock("article", `Activity ${ACTIVITY}`)).includes(text),
  );
});

// Next week plans carry no status (see the superseded table), so only This week
// records persist a chosen status.
for (const week of ["This week"] as const) {
  for (const status of ["Not started", ...STATUS_CHOICES]) {
    void test(`status persists ${week} ${status}`, async () => {
      await openLeadReport();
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
      await assertStatus(week, text, status);
      await itemAction(week, text, "More details");
      assert.equal(
        await getAttr(await namedRef("button", status), "aria-pressed"),
        "true",
      );
      if (status === "Paused")
        assert.equal(
          await value("Pause reason *"),
          "E2E waiting on a dependency",
        );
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
  const text = "E2E status icon menu";
  await addActivity(text);
  await assertStatus("This week", text, "Done");
  // A pause needs a reason before the inline status flow can patch the item.
  await chooseStatus("This week", text, "Paused");
  await namedRef("textbox", `Paused reason — ${text}`);
  await command(["press", "Escape"]);
  assert.equal(
    refsByRole(await snapshot(), "textbox", `Paused reason — ${text}`).length,
    0,
  );
  await assertStatus("This week", text, "Done");
  for (const status of ["Not started", "Postponed", "In progress", "Done"]) {
    await chooseStatus("This week", text, status);
    await waitStatus("This week", text, status);
  }
  await saveDraft();
  await reloadOverview();
  await assertStatus("This week", text, "Done");
  assert.equal(await statusButtonCount(text), 1);
});

void test("leaving Paused clears the saved reason", async () => {
  await openLeadReport();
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
  assert.ok(
    !(await weekBlock("This week", text)).includes("E2E reason to clear"),
  );
  await openEditor("This week", text);
  await clickRole("button", "Paused");
  assert.equal(await value("Pause reason *"), "");
  await cancelUpdate("This week");
  await discardChanges();
});

void test("covering risk locks canonical item status", async () => {
  await openLeadReport();
  const before = await writeCount();
  // A covering risk disables status choices and explains how to unlock them.
  await clickRef(
    await weekControl(
      "This week",
      LEAD_FORM_FIXTURE.currentText,
      "button",
      statusButtonName(LEAD_FORM_FIXTURE.currentText),
      PRODUCT,
    ),
  );
  await waitText("Set by risk:");
  assert.equal(
    await getAttr(await namedRef("menuitem", "Done"), "aria-disabled"),
    "true",
  );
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
      "Status is set by the covering risk/blocker — resolve it in Risks & Blockers to change.",
    ),
  );
  assert.equal(scopeCount(form, "group", "Status"), 0);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  await assertStatus(
    "This week",
    LEAD_FORM_FIXTURE.currentText,
    "In progress",
    PRODUCT,
  );
});

void test("Resolve plan records Done immediately with retained audit", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const text = "E2E terminal completed result";
  await addInProgress(text);
  await itemAction("This week", text, "Resolve plan");
  await clickRef(await namedRef("button", "Done", RESOLVE_PLAN_FORM));
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus("This week", text, "Done");
  await findRole("DisclosureTriangle", "History · 1", "click");
  assert.ok(
    (await weekBlock("This week", text)).includes(
      `Completed by ${LEAD_FORM_FIXTURE.leadName}`,
    ),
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
    const text = `E2E terminal ${week} cancelled plan`;
    await addInProgress(text, week);
    await itemAction(week, text, "Resolve plan");
    const before = await writeCount();
    await clickRef(
      await namedRef("button", "Cancel", {
        role: "form",
        name: "Resolve plan",
      }),
    );
    await waitClosed({ role: "form", name: "Resolve plan" });
    assert.equal(await writeCount(), before);
    await itemAction(week, text, "Resolve plan");
    await clickRole("button", "Won't do");
    await clickRole("button", "Save outcome");
    await waitText("Explain why this plan will not be done.");
    await fill("Why won't this be done?", "E2E superseded requirement");
    await clickRole("button", "Save outcome");
    await waitClosed({ role: "form", name: "Resolve plan" });
    await reloadOverview();
    await assertStatus(week, text, "Won't do");
    assert.ok(
      (await weekBlock(week, text)).includes(
        "Won't do · E2E superseded requirement",
      ),
    );
    await clickRef(await weekControl(week, text, "button", "Restore"));
    await waitText("Plan restored");
    await waitClosed({ role: "form", name: "Restore plan" });
    await reloadOverview();
    assert.equal(refsByRole(await snapshot(), "button", "Restore").length, 0);
    const historyGroup = await weekGroup(week, text);
    assert.match(
      historyGroup.snapshot,
      /DisclosureTriangle "History · 2" \[expanded=false\]/u,
    );
    const titleSelector = `.overview-record-trigger[aria-label=${JSON.stringify(
      `Edit text: ${text}, ${week}`,
    )}]`;
    const historySelector = `[data-overview-item-preview]:has(> ${titleSelector}) details > summary`;
    const historyDetails = `[data-overview-item-preview]:has(> ${titleSelector}) details`;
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
        weekGroups(data, week, text, ACTIVITY).some((group) =>
          group.snapshot.includes(
            'DisclosureTriangle "History · 2" [expanded=true]',
          ),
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
    assert.equal(
      await historyText(LEAD_FORM_FIXTURE.previousReportId),
      previous,
    );
  });
}

const RECOVERY_CASES = [
  [OPEN_WORK_FIXTURE.paused, "Resume paused work", "Continue"],
  [OPEN_WORK_FIXTURE.automaticPaused, "Resume paused work", "Continue"],
  [OPEN_WORK_FIXTURE.continue, "Continue work", "Continue"],
  [OPEN_WORK_FIXTURE.deferred, "Replan deferred work", "Plan next"],
  [OPEN_WORK_FIXTURE.planned, "Plan this work", "Plan next"],
] as const;

void test("open work Done records the changed result and readable prior text", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await fill("This period's update", "E2E finished recovered historical work");
  await clickRef(await namedRef("button", "Done", RESOLVE_PLAN_FORM));
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus(
    "This week",
    "E2E finished recovered historical work",
    "Done",
  );
  await findRole("DisclosureTriangle", "History · 1", "click");
  const current = await weekBlock(
    "This week",
    "E2E finished recovered historical work",
  );
  assert.ok(current.includes(`Previous: ${OPEN_WORK_FIXTURE.continue}`));
  assert.ok(current.includes(`Completed by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

for (const [text, action, outcome] of RECOVERY_CASES) {
  void test(`open work ${text} ${action} creates a ${outcome} commitment without changing history`, async () => {
    await openLeadReport();
    const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
    await openLeadReport();
    await waitOpenWork();
    assert.ok((await openWorkRow(text)).snapshot.includes(action));
    await recoverWork(text, action, outcome);
    assert.equal(
      await historyText(OPEN_WORK_FIXTURE.archiveReportId),
      previous,
    );
  });
}

for (const text of [OPEN_WORK_FIXTURE.completed, OPEN_WORK_FIXTURE.cancelled]) {
  void test(`Reopen in this report restores ${text} without changing history`, async () => {
    await openLeadReport();
    const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
    await openLeadReport();
    await expandOpenWork();
    const observed = await snapshot();
    assert.equal(
      scopeCount(observed, "DisclosureTriangle", TERMINAL_SUMMARY),
      1,
      `Terminal work; names seen: ${roleNames(observed, "DisclosureTriangle")}`,
    );
    await recoverWork(text, "Reopen in this report", "Plan next");
    assert.equal(
      await historyText(OPEN_WORK_FIXTURE.archiveReportId),
      previous,
    );
  });
}

void test("Previous remains read-only", async () => {
  await openLeadReport();
  const before = await writeCount();
  const previous = await weekBlock("Planned last week", PREVIOUS_TEXT, PRODUCT);
  assert.ok(previous.includes(PREVIOUS_TEXT));
  // No control edits, moves or sets the status of the prior-week occurrence:
  // only the verdict rail acts, and it writes the selected week.
  assert.doesNotMatch(
    previous,
    /(?:button|menuitem) "(?:Edit text|View text|Choose outcome|Move to|Restore)/u,
  );
  assert.equal(
    buttonNames(previous).filter(
      (name) =>
        !/^(?:Done|In progress|Next week|Paused…|Won’t do…)$/u.test(name),
    ).length,
    0,
    `Previous buttons: ${buttonNames(previous).join(" | ")}`,
  );
  // The Last week column is a read-only record of how the week went.
  const lastWeek = columnBlocks(
    await namedBlock("article", `Product ${PRODUCT}`),
    "Last week",
  );
  assert.ok(lastWeek.length > 0);
  for (const cell of lastWeek) assert.equal(buttonNames(cell).length, 0, cell);
  await reloadOverview();
  assert.ok(
    (await weekBlock("Planned last week", PREVIOUS_TEXT, PRODUCT)).includes(
      PREVIOUS_TEXT,
    ),
  );
  assert.equal(await writeCount(), before);
});

async function verdictControl(role: string, name: string): Promise<string> {
  return weekControl("Planned last week", PREVIOUS_TEXT, role, name, PRODUCT);
}

// A verdict removes the awaiting row: the answer becomes the work item's own
// occurrence in the selected week, with the prior commitment kept in History.
async function assertDecided(column: Week): Promise<void> {
  await waitSnapshot(
    (data) =>
      weekGroups(data, "Planned last week", PREVIOUS_TEXT, PRODUCT).length ===
        0 && weekGroups(data, column, PREVIOUS_TEXT, PRODUCT).length === 1,
    `Expected the verdict answer in ${column}: ${PREVIOUS_TEXT}`,
  );
}

async function waitVerdictReason(label: string): Promise<void> {
  const name = `${label} reason — ${PREVIOUS_TEXT}`;
  await waitSnapshot(
    (data) =>
      weekGroups(data, "Planned last week", PREVIOUS_TEXT, PRODUCT).some(
        (group) => refsByRole(group, "textbox", name).length === 1,
      ),
    `Expected the ${label} reason field`,
  );
}

async function fillVerdictReason(label: string, reason: string) {
  await waitVerdictReason(label);
  await command([
    "fill",
    await verdictControl("textbox", `${label} reason — ${PREVIOUS_TEXT}`),
    reason,
  ]);
  await clickRef(await verdictControl("button", "Save"));
}

void test("Previously planned offers five individual verdicts on the row", async () => {
  await openLeadReport();
  const previous = await weekGroup("Planned last week", PREVIOUS_TEXT, PRODUCT);
  const rail = scopeSnapshot(
    previous,
    "group",
    `How did it go? ${PREVIOUS_TEXT}`,
  );
  for (const verdict of [
    "Done",
    "In progress",
    "Next week",
    "Paused…",
    "Won’t do…",
  ])
    assert.equal(scopeCount(rail, "button", verdict), 1);
});

for (const [verdict, column, status] of [
  ["Done", "This week", "Done"],
  ["Continue", "This week", "In progress"],
  ["Next week", "Next week", "Planned"],
] as const) {
  void test(`Previously planned ${verdict} verdict writes ${column} ${status} and leaves the prior week unchanged`, async () => {
    await openLeadReport();
    const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
    await openLeadReport();
    await clickRef(
      await verdictControl(
        "button",
        verdict === "Continue" ? "In progress" : verdict,
      ),
    );
    await assertDecided(column);
    await assertStatus(column, PREVIOUS_TEXT, status, PRODUCT);
    await reloadOverview();
    await assertDecided(column);
    await assertStatus(column, PREVIOUS_TEXT, status, PRODUCT);
    assert.equal(await recordCount(PREVIOUS_TEXT), 1);
    assert.equal(
      await historyText(LEAD_FORM_FIXTURE.previousReportId),
      previous,
    );
  });
}

void test("Previously planned Paused verdict needs a reason and writes the selected week as paused", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const reason = "E2E verdict pause reason";
  await clickRef(await verdictControl("button", "Paused…"));
  await waitVerdictReason("Paused…");
  const before = await writeCount("leadForm.resolvePlan");
  await clickRef(await verdictControl("button", "Save"));
  await waitText("One line is enough, but it can’t be empty.");
  assert.equal(await writeCount("leadForm.resolvePlan"), before);
  await fillVerdictReason("Paused…", reason);
  await assertDecided("This week");
  await assertStatus("This week", PREVIOUS_TEXT, "Paused", PRODUCT);
  await saveDraft();
  await reloadOverview();
  await assertDecided("This week");
  await assertStatus("This week", PREVIOUS_TEXT, "Paused", PRODUCT);
  await openEditor("This week", PREVIOUS_TEXT, PRODUCT);
  assert.equal(await value("Pause reason *"), reason);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("Previously planned Won't do verdict keeps its reason and leaves the prior week unchanged", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const reason = "E2E verdict won't do reason";
  await clickRef(await verdictControl("button", "Won’t do…"));
  await fillVerdictReason("Won’t do…", reason);
  await assertDecided("This week");
  await reloadOverview();
  await assertDecided("This week");
  assert.ok(
    (await namedBlock("article", `Product ${PRODUCT}`)).includes(
      `Won't do · ${reason}`,
    ),
  );
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("earlier open work is one collapsed line that expands to its items", async () => {
  await openLeadReport();
  await waitOpenWork();
  const collapsed = scopeSnapshot(await snapshot(), "region", REGISTER_NAME);
  assert.equal(
    scopeCount(collapsed, "DisclosureTriangle", OPEN_ITEMS_SUMMARY),
    1,
  );
  assert.equal(scopeCount(collapsed, "listitem"), 0);
  assert.equal(scopeCount(await snapshot(), "heading", REGISTER_NAME), 0);
  for (const [text] of RECOVERY_CASES)
    assert.ok(!collapsed.snapshot.includes(text), text);
  for (const [text, action] of RECOVERY_CASES)
    assert.ok((await openWorkRow(text)).snapshot.includes(action), text);
});

void test("Previous verdict then an explicit edit replans active work without changing its plan", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const text = LEAD_FORM_FIXTURE.previousText;
  // The verdict rail replaced the replan icon: Continue creates the active
  // occurrence, which the lead then rewrites through the canonical editor.
  await clickRef(await verdictControl("button", "In progress"));
  await assertDecided("This week");
  await openEditor("This week", text, PRODUCT);
  await fill("Description *", "E2E explicitly replanned prior work");
  await saveUpdate("This week", PRODUCT);
  await reloadOverview();
  // The answered plan leaves its row: the rewritten record stands in This week
  // with its continuation audit, and the prior commitment itself is not edited.
  await findRole("DisclosureTriangle", "History · 1", "click");
  const replanned = await weekBlock(
    "This week",
    "E2E explicitly replanned prior work",
    PRODUCT,
  );
  assert.ok(replanned.includes(`Continued by ${LEAD_FORM_FIXTURE.leadName}`));
  assert.equal(
    weekGroups(await snapshot(), "Planned last week", text, PRODUCT).length,
    0,
  );
  assert.equal(
    refsByRole(
      await snapshot(),
      "button",
      `Plan this work: ${shortItemLabel(text)}`,
    ).length,
    0,
  );
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

// A carried item rests as "Status not set" with a "Needs status" cue until the
// lead picks a status from its menu.
const CARRIED_MARKER = "Needs status";
const CARRIED_STATUS = "Status not set";

void test("carried work confirms through the status icon without duplicate continuation", async () => {
  await openLeadReport();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  const text = LEAD_FORM_FIXTURE.carriedText;
  await assertStatus(
    "Next week",
    LEAD_FORM_FIXTURE.explicitNextText,
    "Planned",
    parent,
  );
  assert.ok(
    (await weekBlock("This week", text, parent)).includes(CARRIED_MARKER),
  );
  // Choosing the status the carried item already shows is the confirmation.
  await clickRef(
    await weekControl("This week", text, "button", CARRIED_STATUS, parent),
  );
  await clickRole("menuitem", "In progress");
  await waitSnapshot(
    (data) =>
      weekGroups(data, "This week", text, parent).every(
        (group) => !group.snapshot.includes(CARRIED_MARKER),
      ),
    "Expected the carried marker to clear",
  );
  await saveDraft();
  await reloadOverview();
  await assertStatus("This week", text, "In progress", parent);
  assert.ok(
    !(await weekBlock("This week", text, parent)).includes(CARRIED_MARKER),
  );
  assert.equal(await statusButtonCount(text), 1);
  await assertStatus(
    "Next week",
    LEAD_FORM_FIXTURE.explicitNextText,
    "Planned",
    parent,
  );
  assert.equal(await recordCount(LEAD_FORM_FIXTURE.explicitNextText), 1);
});

void test("carried work still confirms when its editor is saved", async () => {
  await openLeadReport();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  const text = LEAD_FORM_FIXTURE.carriedText;
  await openEditor("This week", text, parent);
  await saveUpdate("This week", parent);
  await reloadOverview();
  assert.ok(
    !(await weekBlock("This week", text, parent)).includes(CARRIED_MARKER),
  );
  assert.equal(await statusButtonCount(text), 1);
});

// A saved next step stays with its item: the move is refused, with the reason
// shown, and nothing is written (lead-overview-week-moves).
void test("a carried item and its saved next step refuse a week move", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const parent = LEAD_FORM_FIXTURE.carriedProductName;
  await openEditor("This week", LEAD_FORM_FIXTURE.carriedText, parent);
  await saveUpdate("This week", parent);
  const before = await writeCount();
  for (const [week, text, action, reason] of [
    [
      "This week",
      LEAD_FORM_FIXTURE.carriedText,
      "Move to next week",
      "Its next step is already planned in Next week. Edit the next step instead",
    ],
    [
      "Next week",
      LEAD_FORM_FIXTURE.explicitNextText,
      "Move to this week",
      "A next step stays with its item.",
    ],
  ] as const) {
    await openRecord(week, text, parent);
    const move = await namedRef("button", action, RECORD_POPOVER);
    assert.equal(await getAttr(move, "aria-disabled"), "true");
    await clickRef(move);
    await waitText(reason);
    await closeRecordPopover();
  }
  assert.equal(await writeCount(), before);
  await reloadOverview();
  await weekBlock("This week", LEAD_FORM_FIXTURE.carriedText, parent);
  await weekBlock("Next week", LEAD_FORM_FIXTURE.explicitNextText, parent);
  assert.equal(await recordCount(LEAD_FORM_FIXTURE.explicitNextText), 1);
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("own reviewer record feedback opens from the item's comment control", async () => {
  // lead-item-comment-access: the comment control reveals the record's
  // authorized comments; the Lead's own item may be replied to.
  await openLeadReport();
  const text = LEAD_FORM_FIXTURE.currentText;
  const row = await weekBlock("This week", text, PRODUCT);
  assert.ok(!row.includes(LEAD_FORM_FIXTURE.ownReviewComment));
  const toggle = await weekControl(
    "This week",
    text,
    "button",
    `Discussion: ${text}, 1 comments`,
    PRODUCT,
  );
  await clickRef(toggle);
  await waitText(LEAD_FORM_FIXTURE.ownReviewComment);
  assert.equal(await getAttr(toggle, "aria-expanded"), "true");
  assert.ok(
    (await snapshot()).snapshot.includes(LEAD_FORM_FIXTURE.ownReviewComment),
    "Expected the reviewer comment in the discussion",
  );
});

void test("Parent and stages retains pending outcome details and saves the chosen product", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await waitOpenWork();
  const before = await writeCount();
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await clickRole("button", "Continue");
  await waitText("Parent and stages");
  const initial = scopeSnapshot(await snapshot(), "form", "Resolve plan");
  assert.equal(refsByRole(initial, "combobox", "Parent").length, 0);
  const result = "E2E recovered work with retained outcome details";
  const nextStep = "E2E optional next commitment from the outcome composer";
  await fill("This period's update", result);
  await fill("Next step (optional)", nextStep);
  await findRole("DisclosureTriangle", "Parent and stages", "click");
  await command(["select", await namedRef("combobox", "Parent"), PRODUCT]);
  await waitText("Stage");
  await clickRole("checkbox", "Development");
  assert.equal(await stageChecked("Development"), true);
  const chosenParent = await selectedParent();
  assert.match(chosenParent, /^product:/u);
  await findRole("DisclosureTriangle", "Parent and stages", "click");
  const closed = scopeSnapshot(await snapshot(), "form", "Resolve plan");
  assert.equal(refsByRole(closed, "checkbox", "Development").length, 0);
  assert.equal(refsByRole(closed, "combobox", "Parent").length, 0);
  assert.equal(await value("This period's update"), result);
  assert.equal(await value("Next step (optional)"), nextStep);
  await findRole("DisclosureTriangle", "Parent and stages", "click");
  await waitText("Stage");
  assert.equal(await stageChecked("Development"), true);
  assert.equal(await selectedParent(), chosenParent);
  assert.equal(await value("This period's update"), result);
  assert.equal(await value("Next step (optional)"), nextStep);
  assert.equal(await writeCount(), before);
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  const active = await weekBlock("This week", result, PRODUCT);
  assert.ok(active.includes("Development"));
  await assertStatus("This week", result, "In progress", PRODUCT);
  await assertStatus("Next week", nextStep, "Planned", PRODUCT);
  assert.equal(await recordCount(nextStep), 1);
  await openEditor("This week", result, PRODUCT);
  assert.equal(await stageChecked("Development"), true);
  assert.equal(await value("Description *"), result);
  await cancelUpdate("This week", PRODUCT);
  await waitClosed({
    role: "form",
    name: `This week update for ${PRODUCT}`,
  });
  await assertNotInRegister(OPEN_WORK_FIXTURE.continue);
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("outcome and restore failures retain inputs and retry with audit", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const text = "E2E outcome transport retries preserve lineage";
  const reason = "E2E cancellation input retained after a transport failure";
  await addInProgress(text);
  await itemAction("This week", text, "Resolve plan");
  await clickRole("button", "Won't do");
  await fill("Why won't this be done?", reason);
  const resolveRoute = "**/trpc/*leadForm.resolvePlan*";
  await command(["network", "route", resolveRoute, "--abort"]);
  try {
    await clickRole("button", "Save outcome");
    assert.ok((await waitPlanFailure("Resolve plan")).includes(text));
    assert.equal(await value("Why won't this be done?"), reason);
    const unresolved = await weekBlock("This week", text);
    await assertStatus("This week", text, "In progress");
    assert.ok(!unresolved.includes("Won't do"));
    assert.doesNotMatch(unresolved, /DisclosureTriangle "History/u);
  } finally {
    await command(["network", "unroute", resolveRoute]);
  }
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  assert.ok(
    (await weekBlock("This week", text)).includes(`Won't do · ${reason}`),
  );
  const restoreRoute = "**/trpc/*leadForm.restorePlan*";
  await command(["network", "route", restoreRoute, "--abort"]);
  try {
    await clickRef(await weekControl("This week", text, "button", "Restore"));
    const retained = await waitPlanFailure("Restore plan");
    assert.ok(retained.includes(text));
    assert.ok(retained.includes("The audit history is retained."));
    assert.ok(
      (await weekBlock("This week", text)).includes(`Won't do · ${reason}`),
    );
    assert.equal(
      scopeCount(await snapshot(), "DisclosureTriangle", "History · 1"),
      1,
    );
  } finally {
    await command(["network", "unroute", restoreRoute]);
  }
  await clickRole("button", "Restore plan");
  await waitText("Plan restored");
  await waitClosed({ role: "form", name: "Restore plan" });
  await reloadOverview();
  assert.equal(await statusButtonCount(text), 1);
  await findRole("DisclosureTriangle", "History · 2", "click");
  const restored = await weekBlock("This week", text);
  assert.ok(
    restored.includes(`Marked Won't do by ${LEAD_FORM_FIXTURE.leadName}`),
  );
  assert.ok(restored.includes(reason));
  assert.ok(
    restored.includes(`Restored plan by ${LEAD_FORM_FIXTURE.leadName}`),
  );
  await assertStatus("This week", text, "In progress");
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("Continue outcome limits preserve a result and optional next step of 500 characters", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await clickRole("button", "Continue");
  const result = await fillOutcomeBoundary(
    "This period's update",
    "E2E current outcome boundary ",
  );
  const nextStep = await fillOutcomeBoundary(
    "Next step (optional)",
    "E2E optional next boundary ",
  );
  await pressSaveShortcut("This period's update");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await weekBlock("Next week", nextStep);
  const next = await weekBlock("Next week", nextStep);
  assert.ok(next.includes(nextStep));
  await assertStatus("Next week", nextStep, "Planned");
  assert.equal(await recordCount(nextStep), 1);
  await command(["set", "viewport", "1280", "720"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-720");
  await assertRecordControlReachable("More details", "result-720");
  await assertRecordControlReachable("Cancel", "result-720");
  await clickRef(await namedRef("button", "Cancel", RECORD_POPOVER));
  await waitClosed(RECORD_POPOVER);
  await command(["set", "viewport", "1280", "600"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-600");
  await assertRecordControlReachable("More details", "result-600");
  await assertRecordControlReachable("Cancel", "result-600");
  await clickRef(await namedRef("button", "Cancel", RECORD_POPOVER));
  await waitClosed(RECORD_POPOVER);
  await command(["set", "viewport", "1280", "400"]);
  await openRecord("This week", result);
  await assertRecordSurfaceGeometry("result-400", true);
  await assertRecordControlReachable("More details", "result-400");
  await assertRecordControlReachable("Cancel", "result-400");
  await continueToCanonicalEditor("This week");
  assert.equal(await value("Description *"), result);
  await cancelUpdate("This week");
  await waitClosed({
    role: "form",
    name: `This week update for ${ACTIVITY}`,
  });
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("Plan next outcome limit preserves a commitment of 500 characters", async () => {
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await openWorkOutcome(OPEN_WORK_FIXTURE.planned, "Plan this work");
  await clickRole("button", "Plan next");
  const commitment = await fillOutcomeBoundary(
    "Next-period commitment",
    "E2E next outcome boundary ",
  );
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  await assertStatus("Next week", commitment, "Planned");
  await openEditor("Next week", commitment);
  assert.equal(await value("Description *"), commitment);
  await cancelUpdate("Next week");
  await waitClosed({ role: "form", name: `Next week update for ${ACTIVITY}` });
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});

void test("Won't do outcome limit preserves a reason of 500 characters in history", async () => {
  await openLeadReport();
  const previous = await historyText(LEAD_FORM_FIXTURE.previousReportId);
  await openLeadReport();
  const text = "E2E cancellation boundary target";
  await addInProgress(text);
  await itemAction("This week", text, "Resolve plan");
  await clickRole("button", "Won't do");
  const reason = await fillOutcomeBoundary(
    "Why won't this be done?",
    "E2E cancellation reason boundary ",
  );
  await clickRole("button", "Save outcome");
  await waitText("Plan outcome saved");
  await waitClosed({ role: "form", name: "Resolve plan" });
  await reloadOverview();
  assert.ok(
    (await weekBlock("This week", text)).includes(`Won't do · ${reason}`),
  );
  await findRole("DisclosureTriangle", "History · 1", "click");
  const cancelled = await weekBlock("This week", text);
  assert.ok(cancelled.includes(reason));
  assert.ok(
    cancelled.includes(`Marked Won't do by ${LEAD_FORM_FIXTURE.leadName}`),
  );
  assert.equal(await historyText(LEAD_FORM_FIXTURE.previousReportId), previous);
});

void test("historical plan item limit retains input without changing saved work", async (context) => {
  await prepareE2eData("demo", context.signal, "section-item-limit");
  await openLeadReport();
  const previous = await historyText(OPEN_WORK_FIXTURE.archiveReportId);
  await openLeadReport();
  await expandOpenWork();
  const savedData = await roleText("region", "Status overview");
  const savedWork = await roleText("region", REGISTER_NAME);
  await openWorkOutcome(OPEN_WORK_FIXTURE.continue, "Continue work");
  await clickRole("button", "Continue");
  const result = "E2E item limit keeps this historical result unsaved";
  const nextStep = "E2E item limit keeps this next commitment unsaved";
  await fill("This period's update", result);
  await fill("Next step (optional)", nextStep);
  const scope = { role: "form", name: "Resolve plan" };
  const before = await writeCount("leadForm.resolvePlan");
  for (const attempt of [1, 2]) {
    await clickRef(await namedRef("button", "Save outcome", scope));
    await waitText(ITEM_LIMIT_MESSAGE);
    await waitText("Save outcome");
    const form = scopeSnapshot(await snapshot(), scope.role, scope.name);
    const alert = scopeSnapshot(form, "alert");
    assert.equal(scopeCount(alert, "StaticText", ITEM_LIMIT_MESSAGE), 1);
    assert.equal(await value("This period's update"), result);
    assert.equal(await value("Next step (optional)"), nextStep);
    assert.equal(await writeCount("leadForm.resolvePlan"), before + attempt);
    assert.equal(
      await getAttr(
        await namedRef("button", "Save outcome", scope),
        "disabled",
      ),
      null,
    );
  }
  await clickRef(await namedRef("button", "Cancel", scope));
  await waitClosed(scope);
  await reloadOverview();
  await expandOpenWork();
  const reloaded = await roleText("region", "Status overview");
  assert.equal(reloaded, savedData);
  assert.ok(!reloaded.includes(result));
  assert.ok(!reloaded.includes(nextStep));
  assert.equal(await roleText("region", REGISTER_NAME), savedWork);
  assert.ok(
    (await openWorkRow(OPEN_WORK_FIXTURE.continue)).snapshot.includes(
      "Continue work",
    ),
  );
  assert.equal(await writeCount("leadForm.resolvePlan"), before + 2);
  assert.equal(await historyText(OPEN_WORK_FIXTURE.archiveReportId), previous);
});
