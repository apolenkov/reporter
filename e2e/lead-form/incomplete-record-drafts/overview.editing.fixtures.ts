import assert from "node:assert/strict";

import { shortItemLabel } from "../../../apps/web/src/shared/lib/format/short-label.js";
import {
  command,
  fill,
  findRole,
  getAttr,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../browser.js";
import {
  continueToWriteStep,
  entryLabel,
  OPEN_WORK_FIXTURE,
  openEntry,
  roleText,
  saveDraft,
  type Scope,
  scopeCount,
  scopeSnapshot,
  scopeSnapshots,
  SERVER_UNREACHABLE,
  waitClosed,
  waitScope,
} from "../helpers.js";
import {
  ACTIVITY,
  assertStatus,
  chooseStatus,
  clickRef,
  clickRole,
  escapePattern,
  namedBlock,
  namedRef,
  openEditor,
  REGISTER,
  REGISTER_NAME,
  roleNames,
  TERMINAL_SUMMARY,
  waitStatus,
  type Week,
  weekBlock,
} from "../overview/overview.fixtures.js";
import type { BrowserSnapshot } from "../overview/snapshot-scope.js";
import { chooseVerdict, lastWeek, question, waitAnswer } from "../tests/sections/last-week.js";
import { WEEK_HEADING } from "../week-page.js";

const IN_PROGRESS = "In progress";
const STATUS_OVERVIEW = "Status overview";

export async function saveUpdate(week: Week, parent: string = ACTIVITY): Promise<void> {
  await clickRole("button", "Save");
  await waitClosed({ role: "form", name: `${week} update for ${parent}` });
  await saveDraft();
}

// Typing in a unit's entry line opens the short, non-modal contextual form.
export function addForm(week: Week, parent: string = ACTIVITY): Scope {
  return {
    role: "form",
    name: `Add item for ${parent}, ${week === "This week" ? "current" : "next"} week`,
  };
}

export async function startActivity(
  text: string,
  week: Week = "This week",
  parent: string = ACTIVITY,
): Promise<void> {
  const entry = week === "This week" ? "current" : "next";
  await openEntry(parent, entry);
  await command(["fill", await namedRef("textbox", entryLabel(parent, entry)), text]);
  await waitScope(addForm(week, parent));
}

export async function addActivity(
  text: string,
  week: Week = "This week",
  parent: string = ACTIVITY,
): Promise<void> {
  await startActivity(text, week, parent);
  const form = addForm(week, parent);
  await clickRef(await namedRef("button", "Save", form));
  await waitClosed(form);
  await saveDraft();
}

// A new This week entry is saved as Done (lead-contextual-quick-entry); the
// flows that need open work first move it to In progress.
export async function addInProgress(text: string, week: Week = "This week"): Promise<void> {
  await addActivity(text, week);
  await chooseStatus({ column: "This week", text }, IN_PROGRESS);
  await waitStatus({ column: "This week", text, unplanned: true }, IN_PROGRESS);
  await saveDraft();
}

export async function pressSaveShortcut(label: string): Promise<void> {
  // Focus rather than click: a 500-character field can sit outside the viewport.
  await command(["focus", await namedRef("textbox", label)]);
  await command(["press", process.platform === "darwin" ? "Meta+Enter" : "Control+Enter"]);
}

export async function value(name: string): Promise<unknown> {
  const data = await command(["get", "value", await namedRef("textbox", name)]);
  return data.value;
}

export async function stageChecked(name: string): Promise<boolean> {
  const data = await command(["is", "checked", await namedRef("checkbox", name)]);
  assert.ok(typeof data.checked === "boolean");
  return data.checked;
}

export async function selectedParent(): Promise<string> {
  const data = await command(["get", "value", await namedRef("combobox", "Parent")]);
  assert.ok(typeof data.value === "string");
  return data.value;
}

export async function waitPlanFailure(name: "Resolve plan" | "Restore plan"): Promise<string> {
  await waitText(SERVER_UNREACHABLE);
  const form = scopeSnapshot(await snapshot(), "form", name);
  assert.equal(scopeCount(form, "alert"), 1);
  assert.ok(form.snapshot.includes(SERVER_UNREACHABLE));
  return form.snapshot;
}

/** The maxlength the outcome-boundary textboxes carry. */
const OUTCOME_MAX_LENGTH = 500;

export async function fillOutcomeBoundary(label: string, prefix: string): Promise<string> {
  await waitText(label);
  assert.equal(await getAttr(await namedRef("textbox", label), "maxlength"), "500");
  const boundary = prefix.padEnd(OUTCOME_MAX_LENGTH, "x");
  await fill(label, `${boundary}x`);
  assert.equal(await value(label), boundary);
  return boundary;
}

export async function writeCount(procedure?: string): Promise<number> {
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

export async function historyText(reportId: string): Promise<string> {
  await open(`/reporter/report/${reportId}?mode=overview`);
  await waitScope(WEEK_HEADING);
  await waitText(STATUS_OVERVIEW);
  return roleText("region", STATUS_OVERVIEW);
}

export async function reloadOverview(): Promise<void> {
  await reload();
  await continueToWriteStep();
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
async function expandDisclosure(scope: string, pattern: RegExp): Promise<boolean> {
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
    await findRole("DisclosureTriangle", state.name, { action: "click" });
    await command([
      "wait",
      "--fn",
      disclosureQuery(scope, pattern, "found !== undefined && found.details.open"),
    ]);
  }
  return true;
}

// Only closed work keeps a disclosure. Pending work is listed directly above it.
export async function expandOpenWork(): Promise<void> {
  await lastWeek();
  await command([
    "wait",
    "--fn",
    `document.querySelector(${JSON.stringify(REGISTER)})?.getAttribute('aria-busy') === 'false'`,
  ]);
  assert.ok(await expandDisclosure(REGISTER, TERMINAL_SUMMARY), "Completed and cancelled work");
}

export async function openWorkRow(text: string): Promise<BrowserSnapshot> {
  await expandOpenWork();
  const register = scopeSnapshot(await snapshot(), "region", REGISTER_NAME);
  const matches = scopeSnapshots(register, "listitem").filter((row) => row.snapshot.includes(text));
  assert.equal(matches.length, 1, `Open work: ${text}`);
  const row = matches[0];
  assert.ok(row);
  return row;
}

export async function assertNotInRegister(text: string): Promise<void> {
  await expandOpenWork();
  assert.ok(!(await namedBlock("region", REGISTER_NAME)).includes(text));
  assert.equal(refsByRole(await snapshot(), "button", question(text)).length, 0);
  await continueToWriteStep();
}

// The register suffixes each action name with the occurrence's period range,
// which differs per fixture row, so match the stable prefix only.
function openWorkActionName(action: string, text: string): RegExp {
  const prefix = `${action}: ${shortItemLabel(text)}, `;
  return new RegExp(`^${escapePattern(prefix)}`);
}

export async function openWorkOutcome(text: string, action: string): Promise<void> {
  const row = await openWorkRow(text);
  const refs = refsByRole(row, "button", openWorkActionName(action, text));
  assert.equal(refs.length, 1, `${action}; names seen: ${roleNames(row, "button")}`);
  const ref = refs[0];
  assert.ok(ref);
  await clickRef(ref);
  await waitText("Resolve plan");
}

async function reopenHistoricalWork(
  text: string,
  recovered: string,
  outcome: "Continue" | "Plan next",
): Promise<void> {
  await openWorkOutcome(text, "Reopen in this report");
  await clickRole("button", outcome);
  await fill(outcome === "Continue" ? "This period's update" : "Next-period commitment", recovered);
  await clickRole("button", "Save outcome");
  await waitClosed({ role: "form", name: "Resolve plan" });
}

export async function recoverWork(
  text: string,
  action: string,
  outcome: "Continue" | "Plan next",
): Promise<void> {
  const week: Week = outcome === "Continue" ? "This week" : "Next week";
  // These historical records predate the immediately preceding plan.
  const item = { column: week, text, unplanned: week === "This week" };
  const status = outcome === "Continue" ? IN_PROGRESS : "Planned";
  const recovered = `${text} recovered`;
  if (action === "Reopen in this report") {
    await reopenHistoricalWork(text, recovered, outcome);
  } else {
    await chooseVerdict(text, action);
    await waitAnswer(text);
    await continueToWriteStep();
    await assertStatus(item, status);
    await openEditor(week, text);
    await fill("Description *", recovered);
    await saveUpdate(week);
  }
  await reloadOverview();
  await assertNotInRegister(text);
  const active = await weekBlock(week, recovered);
  assert.ok(active.includes(recovered));
  await assertStatus({ ...item, text: recovered }, status);
}

const CONTINUE_THIS_WEEK = "Continue this week";

export const RECOVERY_CASES = [
  [OPEN_WORK_FIXTURE.paused, CONTINUE_THIS_WEEK, "Continue"],
  [OPEN_WORK_FIXTURE.automaticPaused, CONTINUE_THIS_WEEK, "Continue"],
  [OPEN_WORK_FIXTURE.continue, CONTINUE_THIS_WEEK, "Continue"],
  [OPEN_WORK_FIXTURE.deferred, "Move to next week", "Plan next"],
  [OPEN_WORK_FIXTURE.planned, "Move to next week", "Plan next"],
] as const;

// A carried item rests as "Status not set" with a "Needs status" cue until the
// lead picks a status from its menu.
export const CARRIED_MARKER = "Needs status";

export const CARRIED_STATUS = "Status not set";
