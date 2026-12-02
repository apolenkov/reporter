import assert from "node:assert/strict";

import {
  command,
  getAttr,
  refsByRole,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  saveChanges,
  saveDraft,
  type Scope,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitClosed,
  waitScope,
} from "../../helpers.js";
import {
  click,
  DEADLINE_SEGMENTS,
  type ParentCase,
  RISK_DIALOG,
  scopedClick,
  unitScope,
} from "./form-controls.js";

export async function selectRiskSeverity(
  name: "At risk" | "Blocked",
): Promise<void> {
  await command([
    "scrollintoview",
    await scopedRef(RISK_DIALOG, "button", name),
  ]);
  await scopedClick(RISK_DIALOG, name);
  assert.equal(
    await getAttr(await scopedRef(RISK_DIALOG, "button", name), "aria-pressed"),
    "true",
  );
}

export type RecordKind = "Risk" | "Decision";

function recordForm(parent: ParentCase, kind: RecordKind): Scope {
  return {
    role: "form",
    name: `Add ${kind.toLowerCase()} to ${parent.name}`,
  };
}

// "+ Risk or decision" inside the unit opens one inline form; the radios pick
// the record kind (Risk is the default).
export async function openRecordForm(
  parent: ParentCase,
  kind: RecordKind,
): Promise<Scope> {
  await waitText(parent.name);
  await scopedClick(unitScope(parent), "+ Risk or decision");
  if (kind === "Decision")
    await command(["click", await scopedRef(unitScope(parent), "radio", kind)]);
  const form = recordForm(parent, kind);
  await waitScope(form);
  return form;
}

export async function fillIn(
  form: Scope,
  label: string,
  text: string,
): Promise<void> {
  await command(["fill", await scopedRef(form, "textbox", label), text]);
}

async function chooseOwnedStages(
  parent: ParentCase,
  form: Scope,
): Promise<void> {
  if (parent.kind === "activity") {
    assert.equal(scopeCount(await snapshot(), "group", "Stage"), 0);
    return;
  }
  for (const name of ["Development", "Testing"])
    await command(["check", await scopedRef(form, "checkbox", name)]);
}

export async function createRisk(
  parent: ParentCase,
  text: string,
): Promise<void> {
  const form = await openRecordForm(parent, "Risk");
  await fillIn(form, "Risk", text);
  await chooseOwnedStages(parent, form);
  await scopedClick(form, "+ Add impact and mitigation");
  await fillIn(form, "Impact", `${text} impact`);
  await fillIn(form, "Mitigation", `${text} mitigation`);
  await scopedClick(form, "Save risk");
  await waitClosed(form);
  await saveDraft();
}

export async function expandSupport(
  name: "Risks & Blockers" | "Decisions",
): Promise<void> {
  const data = await snapshot();
  if (refsByRole(data, "button", `Expand ${name}`).length === 1)
    await click(`Expand ${name}`);
  assert.equal(scopeCount(await snapshot(), "region", name), 1);
}

export async function deadlineValue(): Promise<unknown> {
  return (
    await command([
      "eval",
      "Array.from(document.getElementsByTagName('label')).find(label => /^Deadline\\b/.test(label.textContent?.trim() ?? ''))?.control?.value",
    ])
  ).result;
}

async function deadlineSegmentNames(
  scope: Scope,
): Promise<ReadonlyMap<string, string>> {
  const data = scopeSnapshot(await snapshot(), scope.role, scope.name);
  const segments = Object.values(data.refs).filter(
    (entry) => entry.role === "spinbutton",
  );
  assert.equal(segments.length, 3, "Expected three native date segments");
  const names = new Set<string>();
  const ranges = new Map<string, string>();
  for (const segment of segments) {
    const name = segment.name;
    assert.ok(
      typeof name === "string" && name.trim(),
      "Date segment needs an accessible name",
    );
    assert.ok(!names.has(name), "Date segment names must be unique");
    names.add(name);
    const target = await scopedRef(scope, "spinbutton", name);
    assert.equal(await getAttr(target, "aria-valuemin"), "1");
    const maximum = await getAttr(target, "aria-valuemax");
    assert.ok(maximum);
    assert.ok(DEADLINE_SEGMENTS.some((field) => field.maximum === maximum));
    assert.ok(!ranges.has(maximum), "Date segment ranges must be unique");
    ranges.set(maximum, name);
  }
  return ranges;
}

// `impactLabel` is the label of the Impact field the dialog shows: a new
// decision on the author's form has it optional, a saved one required.
export async function setDeadline(
  scope: Scope,
  deadline: "2000-01-01" | "",
  impactLabel: "Impact" | "Impact *",
): Promise<void> {
  // Native date segment names follow the browser locale; their ranges are stable.
  const names = await deadlineSegmentNames(scope);
  for (const segment of DEADLINE_SEGMENTS) {
    const name = names.get(segment.maximum);
    assert.ok(name);
    await command(["click", await scopedRef(scope, "spinbutton", name)]);
    await command(["press", "Backspace"]);
    for (const digit of deadline === "" ? "" : segment.digits)
      await command(["press", digit]);
  }
  const impact = await scopedRef(scope, "textbox", impactLabel);
  await command(["scrollintoview", impact]);
  await command(["click", impact]);
  assert.equal(await deadlineValue(), deadline);
}

export async function createDecision(
  parent: ParentCase,
  text: string,
): Promise<void> {
  const form = await openRecordForm(parent, "Decision");
  await fillIn(form, "Decision", text);
  await chooseOwnedStages(parent, form);
  await scopedClick(form, "+ Add impact and deadline");
  await fillIn(form, "Impact", `${text} impact`);
  await setDeadline(form, "2000-01-01", "Impact");
  await scopedClick(form, "Save decision");
  await waitClosed(form);
  await saveChanges();
}
