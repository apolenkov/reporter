import assert from "node:assert/strict";
import test from "node:test";

import { MAX_ACTIVITY_NAME_LENGTH, SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";

import { openLeadReport } from "../../access.js";
import {
  command,
  findRole,
  getAttr,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  saveDraft,
  scopedRef,
  scopeSnapshots,
  waitButton,
  waitClosed,
  waitScope,
  waitSnapshot,
  WEEKLY_TITLE_LABEL,
} from "../../helpers.js";
import {
  ACTIVITY_ARTICLE,
  clickIn,
  fillIn,
  inputValue,
  namedScope,
  type Scope,
  WEEKLY_EDIT,
  WEEKLY_FORM,
} from "./entry-controls.js";
import { checkRecordLimit } from "./item-limits.js";

const RISK_RECORD_COUNT = 2;
const DECISION_RECORD_COUNT = 3;

type SupportKind = "risk" | "decision";

async function saveDraftAndReload(): Promise<void> {
  await saveDraft();
  await reload();
  await continueToWriteStep();
}

async function openSupportAddForm(kind: SupportKind): Promise<Scope> {
  await openLeadReport();
  await continueToWriteStep();
  const activity = { role: "article", name: ACTIVITY_ARTICLE };
  await clickIn(activity, kind === "risk" ? "+ Risk" : "+ Decision");
  const dialog = {
    role: "form",
    name: `Add ${kind} to ${LEAD_FORM_FIXTURE.activityName}`,
  };
  await waitScope(dialog);
  return dialog;
}

/** Fills every field, then drives each one over the limit and back to its boundary value. */
async function fillToTextLimits(
  dialog: Scope,
  kind: SupportKind,
  fields: readonly string[],
): Promise<string[]> {
  for (const label of fields) await fillIn(dialog, label, `E2E ${kind} ${label}`);
  const boundaries = fields.map((label) =>
    `E2E ${kind} ${label} `.padEnd(SAFE_TEXT_MAX_LENGTH, "x"),
  );
  for (const [index, label] of fields.entries()) {
    const boundary = await checkRecordLimit(dialog, label, {
      prefix: `E2E ${kind} ${label} `,
      saveLabel: `Save ${kind}`,
      validation: "on-save",
    });
    assert.equal(boundary, boundaries[index]);
  }
  return boundaries;
}

async function expandSupportList(kind: SupportKind, editName: string): Promise<Scope> {
  const heading = kind === "risk" ? "Risks & Blockers" : "Decisions";
  const count = kind === "risk" ? RISK_RECORD_COUNT : DECISION_RECORD_COUNT;
  const section = { role: "region", name: heading };
  await waitButton(`${heading} ( ${count} )`);
  await findRole("button", `${heading} ( ${count} )`, { action: "click" });
  await waitSnapshot(
    (data) =>
      scopeSnapshots(data, section.role, section.name).some(
        (region) => refsByRole(region, "button", editName).length === 1,
      ),
    `Expected ${editName} in ${heading}`,
  );
  return section;
}

async function openSavedRecord(kind: SupportKind, text: string): Promise<Scope> {
  // The overview renders before the saved record hydrates; wait for it.
  await command(["wait", "--fn", `document.body.textContent.includes(${JSON.stringify(text)})`]);
  // Saved records are edited from their section list.
  const editName = `${text}: edit ${kind}`;
  const section = await expandSupportList(kind, editName);
  const editRef = await scopedRef(section, { role: "button", name: editName });
  await command(["scrollintoview", editRef]);
  await command(["click", editRef]);
  const edited = {
    role: "dialog",
    name: kind === "risk" ? `Edit risk — ${LEAD_FORM_FIXTURE.activityName}` : "Edit decision",
  };
  await waitScope(edited);
  return edited;
}

async function checkSupportTextLimits(kind: SupportKind): Promise<void> {
  // Impact and mitigation (or deadline) are expanded inline by default.
  const fields = kind === "risk" ? ["Risk", "Impact", "Mitigation"] : ["Decision", "Impact"];
  const dialog = await openSupportAddForm(kind);
  const boundaries = await fillToTextLimits(dialog, kind, fields);
  await clickIn(dialog, `Save ${kind}`);
  await waitClosed(dialog);
  await saveDraftAndReload();
  const text = boundaries.at(0);
  assert(text);
  const edited = await openSavedRecord(kind, text);
  // Saved complete, the record's details are required again.
  for (const [index, label] of fields.entries())
    assert.equal(
      await inputValue(edited, label.endsWith(" *") ? label : `${label} *`),
      boundaries[index],
    );
  await clickIn(edited, "Cancel");
  await waitClosed(edited);
}

async function checkWeeklyFieldLimit(label: string, limit: number): Promise<void> {
  const fieldName = label === WEEKLY_TITLE_LABEL ? /^Weekly title(?: |$)/ : /^Description(?: |$)/;
  await fillIn(WEEKLY_FORM, label, "x".repeat(limit + 1));
  assert.equal(
    await getAttr(
      await scopedRef(WEEKLY_FORM, { role: "textbox", name: fieldName }),
      "aria-invalid",
    ),
    "true",
  );
  assert.equal(
    (
      await command([
        "is",
        "enabled",
        await scopedRef(WEEKLY_FORM, { role: "button", name: "Save weekly fields" }),
      ])
    ).enabled,
    false,
  );
  assert.match(
    namedScope(await snapshot(), WEEKLY_FORM).snapshot,
    new RegExp(String.raw`${label} must be ${limit} characters or fewer\.`),
  );
  await fillIn(WEEKLY_FORM, fieldName, "x".repeat(limit));
  assert.equal(
    await getAttr(await scopedRef(WEEKLY_FORM, { role: "textbox", name: label }), "aria-invalid"),
    "false",
  );
}

async function checkWeeklyTextLimits(): Promise<void> {
  await openLeadReport();
  await continueToWriteStep();
  await findRole("button", WEEKLY_EDIT, { action: "click" });
  for (const [label, limit] of [
    [WEEKLY_TITLE_LABEL, MAX_ACTIVITY_NAME_LENGTH],
    ["Description", SAFE_TEXT_MAX_LENGTH],
  ] as const) {
    await checkWeeklyFieldLimit(label, limit);
  }
  await clickIn(WEEKLY_FORM, "Save weekly fields");
  await waitClosed(WEEKLY_FORM);
  await saveDraftAndReload();
  // The saved title now names the Activity and its edit control; the
  // description shows read-only in its header before the form is reopened.
  const savedTitle = "x".repeat(MAX_ACTIVITY_NAME_LENGTH);
  await waitButton(`Edit weekly fields for ${savedTitle}`);
  await waitText("x".repeat(SAFE_TEXT_MAX_LENGTH));
  await findRole("button", `Edit weekly fields for ${savedTitle}`, { action: "click" });
  assert.equal(await inputValue(WEEKLY_FORM, WEEKLY_TITLE_LABEL), savedTitle);
  assert.equal(await inputValue(WEEKLY_FORM, "Description"), "x".repeat(SAFE_TEXT_MAX_LENGTH));
}

export function registerFieldLimitsCases(): void {
  for (const kind of ["risk", "decision"] as const) {
    void test(`${kind} text limits reject oversized fields and persist corrected boundaries`, () =>
      checkSupportTextLimits(kind));
  }
  void test(
    "weekly title and description limits disable invalid saves and persist boundaries",
    checkWeeklyTextLimits,
  );
}
