import assert from "node:assert/strict";
import test from "node:test";

import { MAX_ACTIVITY_NAME_LENGTH, SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";

import { openLeadReport } from "../../access.js";
import { command, getAttr, snapshot, waitText } from "../../browser.js";
import { assertFocused } from "../../focus.js";
import {
  continueToWriteStep,
  saveDraft,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitClosed,
  waitScope,
  WEEKLY_TITLE_LABEL,
} from "../../helpers.js";
import {
  ACTIVITY,
  clearTextbox,
  click,
  persistedOverviewReload,
  PRODUCT,
  scopedClick,
  WEEKLY_FORM,
} from "./form-controls.js";

async function weeklyFill(name: string, text: string): Promise<void> {
  const target = await scopedRef(WEEKLY_FORM, {
    role: "textbox",
    name: new RegExp(`^${name}(?:$| )`),
  });
  if (text === "") {
    await clearTextbox(target);
    return;
  }
  await command(["fill", target, text]);
}

async function weeklyValue(name: string): Promise<unknown> {
  return (
    await command([
      "get",
      "value",
      await scopedRef(WEEKLY_FORM, { role: "textbox", name: new RegExp(`^${name}(?:$| )`) }),
    ])
  ).value;
}

const editWeeklyName = (name: string): string => `Edit weekly fields for ${name}`;

/** Weekly fields stay closed at rest: neither the form nor its inputs render. */
async function assertWeeklyClosed(): Promise<void> {
  await waitClosed(WEEKLY_FORM);
  const data = await snapshot();
  assert.equal(scopeCount(data, "textbox", /^Weekly title(?: |$)/), 0);
  assert.equal(scopeCount(data, "textbox", /^Description(?: |$)/), 0);
}

/** Opens the weekly fields from the Activity header edit control (named by the displayed title). */
async function openWeeklyFields(displayedTitle: string): Promise<void> {
  await click(editWeeklyName(displayedTitle));
  await waitScope(WEEKLY_FORM);
}

/** Save closes the form and returns focus to the edit control, which carries the new displayed title. */
async function saveWeeklyFields(displayedTitle: string): Promise<void> {
  await scopedClick(WEEKLY_FORM, "Save weekly fields");
  await assertWeeklyClosed();
  await assertFocused(editWeeklyName(displayedTitle));
  await saveDraft();
}

async function activityHeader(displayedTitle: string): Promise<string> {
  return scopeSnapshot(await snapshot(), "article", `Activity ${displayedTitle}`).snapshot;
}

async function assertOnlyActivitiesAreEditable(): Promise<void> {
  // No weekly input at rest; only Activities carry the edit control.
  await assertWeeklyClosed();
  const rest = await snapshot();
  assert.equal(scopeCount(rest, "button", editWeeklyName(ACTIVITY.name)), 1);
  assert.equal(scopeCount(rest, "button", editWeeklyName(PRODUCT.name)), 0);
}

async function assertCancelDiscardsEdits(): Promise<void> {
  await openWeeklyFields(ACTIVITY.name);
  const titleBefore = await weeklyValue(WEEKLY_TITLE_LABEL);
  const descriptionBefore = await weeklyValue("Description");
  await weeklyFill(WEEKLY_TITLE_LABEL, "E2E cancelled title");
  await weeklyFill("Description", "E2E cancelled description");
  await scopedClick(WEEKLY_FORM, "Cancel");
  await assertWeeklyClosed();
  await assertFocused(editWeeklyName(ACTIVITY.name));
  assert.equal((await activityHeader(ACTIVITY.name)).includes("E2E cancelled"), false);
  await openWeeklyFields(ACTIVITY.name);
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), titleBefore);
  assert.equal(await weeklyValue("Description"), descriptionBefore);
}

async function saveAndAssertWeeklyValues(title: string, description: string): Promise<void> {
  await weeklyFill(WEEKLY_TITLE_LABEL, title);
  await weeklyFill("Description", description);
  await saveWeeklyFields(title);
  await persistedOverviewReload(title);
  await assertWeeklyClosed();
  // The saved values show as read-only text in the Activity header.
  const header = await activityHeader(title);
  assert.ok(header.includes(title));
  assert.ok(header.includes(description));
  await openWeeklyFields(title);
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), title);
  assert.equal(await weeklyValue("Description"), description);
}

async function assertResetToCatalogueName(description: string): Promise<void> {
  await scopedClick(WEEKLY_FORM, "Reset to catalogue name");
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), "");
  assert.equal(await weeklyValue("Description"), description);
  await saveWeeklyFields(ACTIVITY.name);
  await persistedOverviewReload(ACTIVITY.name);
  assert.ok((await activityHeader(ACTIVITY.name)).includes(description));
  await openWeeklyFields(ACTIVITY.name);
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), "");
  assert.equal(await weeklyValue("Description"), description);
}

async function assertDescriptionCanBeCleared(description: string): Promise<void> {
  await weeklyFill("Description", "");
  assert.equal(await weeklyValue("Description"), "");
  await saveWeeklyFields(ACTIVITY.name);
  await persistedOverviewReload(ACTIVITY.name);
  assert.equal((await activityHeader(ACTIVITY.name)).includes(description), false);
  await openWeeklyFields(ACTIVITY.name);
  assert.equal(await weeklyValue("Description"), "");
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), "");
}

async function weeklyFieldsSaveCancelAndReset(): Promise<void> {
  const title = "E2E weekly activity";
  const description = "E2E weekly activity description";
  await openLeadReport();
  await continueToWriteStep();
  await waitText(ACTIVITY.name);
  await assertOnlyActivitiesAreEditable();
  await assertCancelDiscardsEdits();
  await saveAndAssertWeeklyValues(title, description);
  await assertResetToCatalogueName(description);
  await assertDescriptionCanBeCleared(description);
}

async function assertTitleOverLimitBlocksSave(): Promise<void> {
  await weeklyFill(WEEKLY_TITLE_LABEL, "T".repeat(MAX_ACTIVITY_NAME_LENGTH + 1));
  await waitText("Weekly title must be 200 characters or fewer.");
  assert.equal(
    await getAttr(
      await scopedRef(WEEKLY_FORM, { role: "textbox", name: /^Weekly title/ }),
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
}

async function assertDescriptionOverLimitFlagged(): Promise<void> {
  await weeklyFill("Description", "D".repeat(SAFE_TEXT_MAX_LENGTH + 1));
  await waitText("Description must be 500 characters or fewer.");
  assert.equal(
    await getAttr(
      await scopedRef(WEEKLY_FORM, { role: "textbox", name: /^Description/ }),
      "aria-invalid",
    ),
    "true",
  );
}

async function weeklyFieldsEnforceLimits(): Promise<void> {
  const longTitle = "T".repeat(MAX_ACTIVITY_NAME_LENGTH);
  await openLeadReport();
  await continueToWriteStep();
  await waitText(ACTIVITY.name);
  await openWeeklyFields(ACTIVITY.name);
  await assertTitleOverLimitBlocksSave();
  await weeklyFill(WEEKLY_TITLE_LABEL, longTitle);
  await assertDescriptionOverLimitFlagged();
  await weeklyFill("Description", "D".repeat(SAFE_TEXT_MAX_LENGTH));
  await saveWeeklyFields(longTitle);
  await persistedOverviewReload(longTitle);
  await openWeeklyFields(longTitle);
  assert.equal(await weeklyValue(WEEKLY_TITLE_LABEL), longTitle);
  assert.equal(await weeklyValue("Description"), "D".repeat(SAFE_TEXT_MAX_LENGTH));
}

export function registerWeeklyFieldsCases(): void {
  void test(
    "activity weekly title and description open on demand, then save, cancel and reset",
    weeklyFieldsSaveCancelAndReset,
  );
  void test(
    "activity weekly fields enforce title and description limits",
    weeklyFieldsEnforceLimits,
  );
}
