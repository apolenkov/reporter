import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import {
  command,
  findRole,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import { assertFocused } from "../../focus.js";
import {
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  setOffline,
  waitAutosaveStatus,
  waitClosed,
} from "../../helpers.js";
import { scopeSnapshots } from "../../snapshot-scope.js";
import {
  assertPersistedItem,
  assertSavePost,
  postCount,
  reportActionsDisabled,
  saveActivityUpdate,
  settleResumedSave,
} from "./draft-persistence.js";
import {
  ACTIVITY_ARTICLE,
  ACTIVITY_FORM,
  ADD_FORM,
  assertPendingSubmissionActions,
  clickCompletion,
  clickIn,
  disabledRef,
  ENTRY_TEXT,
  fillIn,
  inputValue,
  namedScope,
  openItemEditor,
  RETRY_SAVE,
  SAVE_ROUTE,
  startActivityUpdate,
  WEEKLY_EDIT,
  WEEKLY_FORM,
} from "./entry-controls.js";

export function registerAutosaveCases(): void {
  void test("draft changes persist after reload", async () => {
    await openLeadReport();
    await command(["network", "requests"]);
    await startActivityUpdate("E2E persisted draft item");
    await saveActivityUpdate("E2E persisted draft item");
    await saveDraft();
    await assertSavePost();
    await assertPersistedItem("E2E persisted draft item");
    // The explicit details action opens the canonical editor with the saved text.
    await openItemEditor("E2E persisted draft item");
    assert.equal(
      await inputValue(ACTIVITY_FORM, "Description *"),
      "E2E persisted draft item",
    );
    await clickIn(ACTIVITY_FORM, "Cancel");
    await waitClosed(ACTIVITY_FORM);
  });
  void test("save failure preserves local changes and recovers", async () => {
    const text = "E2E retained after induced failure";
    await openLeadReport();
    await startActivityUpdate(text);
    await command(["network", "requests"]);
    await command(["network", "route", SAVE_ROUTE, "--abort"]);
    try {
      await clickIn(ADD_FORM, "Save");
      await waitText(
        "Save failed. Your update is still here; try saving again.",
      );
      assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
      assertPendingSubmissionActions(await snapshot());
      assert.equal(await reportActionsDisabled(), true);
    } finally {
      await command(["network", "unroute", SAVE_ROUTE]);
    }
    await saveActivityUpdate(text);
    await assertSavePost();
    await assertPersistedItem(text);
  });
  void test("failed autosave retries through the draft action and persists", async () => {
    const text = "E2E draft coordinator retry";
    await openLeadReport();
    await command(["network", "requests"]);
    // The weekly fields stay closed until the Activity's edit control opens them.
    assert.equal(scopeCount(await snapshot(), "form", WEEKLY_FORM.name), 0);
    await findRole("button", WEEKLY_EDIT, "click");
    await command(["network", "route", SAVE_ROUTE, "--abort"]);
    try {
      await fillIn(WEEKLY_FORM, "Description", text);
      await clickIn(WEEKLY_FORM, "Save weekly fields");
      await waitClosed(WEEKLY_FORM);
      await waitAutosaveStatus("Some changes are not saved");
      // The unsaved value stays visible as read-only text in the Activity header.
      assert.ok(
        scopeSnapshot(
          await snapshot(),
          "article",
          ACTIVITY_ARTICLE,
        ).snapshot.includes(text),
      );
      const ref = oneRef(await snapshot(), "button", RETRY_SAVE);
      const state = await command(["is", "enabled", ref]);
      assert.equal(state.enabled, true);
    } finally {
      await command(["network", "unroute", SAVE_ROUTE]);
    }
    await command(["network", "requests", "--clear"]);
    try {
      await setOffline(true);
      await clickCompletion(RETRY_SAVE);
      // The retry is accepted and paused; the failed-save action is gone.
      await waitAutosaveStatus(
        "You’re offline — changes will save when the connection returns",
      );
      assert.equal(
        refsByRole(await snapshot(), "button", RETRY_SAVE).length,
        0,
      );
      assert.equal(
        await postCount("reports.saveDraft"),
        0,
        "The paused Retry must not send until connectivity returns",
      );
    } finally {
      await setOffline(false);
    }
    await settleResumedSave();
    await assertSavePost();
    // A resume that raced the network coming back is retried once.
    assert.ok((await postCount("reports.saveDraft")) >= 1);
    await reload();
    await waitText(text);
    await findRole("button", WEEKLY_EDIT, "click");
    assert.equal(await inputValue(WEEKLY_FORM, "Description"), text);
    // Cancel closes the form and returns focus to the edit control.
    await clickIn(WEEKLY_FORM, "Cancel");
    await waitClosed(WEEKLY_FORM);
    await assertFocused(WEEKLY_EDIT);
  });
  void test("pending canonical save locks write actions until connectivity returns", async () => {
    const text = "E2E paused canonical save";
    await openLeadReport();
    await startActivityUpdate(text);
    await command(["network", "requests"]);
    await command(["network", "requests", "--clear"]);
    try {
      await setOffline(true);
      await clickIn(ADD_FORM, "Save");
      await waitAutosaveStatus(
        "You’re offline — changes will save when the connection returns",
      );
      // The live status, not a healthy manual Save button, proves the write is
      // paused. Busy/disabled Retry presentation is asserted in error recovery.
      const editor = namedScope(await snapshot(), ADD_FORM);
      disabledRef(editor, "button", "Save");
      // The paused input is read-only so the waiting text cannot be edited away.
      disabledRef(editor, "textbox", ENTRY_TEXT);
      // The short add form is not modal (lead-status-overview-actions: creation
      // is inline), but only one item editor may be open: starting another
      // unit's item while this save waits must not open a second editor or drop
      // the waiting input.
      const pending = await snapshot();
      assertPendingSubmissionActions(pending);
      const other = oneRef(
        pending,
        "textbox",
        entryLabel(LEAD_FORM_FIXTURE.productName),
      );
      await command(["scrollintoview", other]);
      await command(["fill", other, "E2E competing entry"]);
      const afterOther = await snapshot();
      assert.equal(
        scopeSnapshots(
          afterOther,
          "form",
          /^(?:Add item for |.* week update for )/u,
        ).length,
        1,
        "Exactly one item editor is open while a save waits",
      );
      assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
      assert.equal(await reportActionsDisabled(), true);
      // Escape while the save waits closes nothing: the input stays.
      await command(["press", "Escape"]);
      assert.equal(
        refsByRole(await snapshot(), "alertdialog", "Discard changes?").length,
        0,
      );
      assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
      assert.equal(
        await postCount("reports.saveDraft"),
        0,
        "A paused mutation must wait before sending the save POST",
      );
    } finally {
      await setOffline(false);
    }
    await waitClosed(ADD_FORM);
    assert.equal(
      refsByRole(await snapshot(), "alertdialog", "Discard changes?").length,
      0,
      "The settled pending save leaves no discard dialog behind",
    );
    await saveDraft();
    await assertSavePost();
    await assertPersistedItem(text);
  });
}
