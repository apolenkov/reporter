import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import {
  command,
  findRole,
  getUrl,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopedRef,
  waitButton,
  waitClosed,
  waitNotification,
  waitScope,
} from "../../helpers.js";
import {
  injectSlidesNavigation,
  waitForBrowserDialog,
} from "../../incomplete-record-drafts/modal-background.js";
import { postCount, reportActionsDisabled } from "./draft-persistence.js";
import {
  ADD_FORM,
  assertPendingSubmissionActions,
  clearEntry,
  ENTRY_TEXT,
  inputValue,
  namedScope,
  startActivityUpdate,
  statusName,
  VIEW_MODE,
  WEEKLY_EDIT,
} from "./entry-controls.js";

export function registerPendingNavigationCases(): void {
  void test("pending edits guard navigation and competing write actions", async () => {
    const text = "E2E pending input";
    await openLeadReport();
    await continueToWriteStep();
    const originalUrl = await getUrl();
    await startActivityUpdate(text);
    await waitText("Save or discard the open change before using report actions.");
    assertPendingSubmissionActions(await snapshot());
    assert.equal(await reportActionsDisabled(), true);
    await injectSlidesNavigation("reachable");
    const dialog = await waitForBrowserDialog();
    assert.equal(dialog.hasDialog, true);
    assert.equal(dialog.type, "confirm");
    assert.equal(dialog.message, "You have an unsaved update. Do you want to leave this page?");
    await command(["dialog", "dismiss"]);
    assert.equal(await getUrl(), originalUrl);
    assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
    // There is no discard dialog: Escape clears the entry and a second Escape
    // on the empty entry closes the form.
    await clearEntry();
    await waitNotification("Entry cleared.");
    const undo = await scopedRef({ role: "region", name: "Notifications alt+T" }, "button", "Undo");
    await command(["click", undo]);
    assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
    assert.equal(await reportActionsDisabled(), true);
    await clearEntry();
    await command(["press", "Escape"]);
    await waitClosed(ADD_FORM);
    assert.equal(await reportActionsDisabled(), false);
  });
  void test("accepted navigation retains pending input without changing the saved report", async () => {
    const text = "E2E uncommitted input after accepted navigation";
    const path = `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`;
    const deck = {
      role: "group",
      name: "Status slide deck (use arrow keys to navigate slides)",
    };
    await openLeadReport();
    await continueToWriteStep();
    await startActivityUpdate(text);
    await command(["network", "requests"]);
    await command(["network", "requests", "--clear"]);
    await injectSlidesNavigation("reachable");
    const dialog = await waitForBrowserDialog();
    assert.equal(dialog.hasDialog, true);
    assert.equal(dialog.type, "confirm");
    assert.equal(dialog.message, "You have an unsaved update. Do you want to leave this page?");
    const accepted = await command(["dialog", "accept"]);
    assert.equal(accepted.handled, true);
    assert.equal(accepted.accepted, true);
    await command(["wait", "--url", "**/reporter/report**mode=slides**"]);
    const slidesUrl = new URL(await getUrl());
    assert.equal(slidesUrl.pathname, path);
    assert.equal(slidesUrl.searchParams.get("mode"), "slides");
    await waitScope(deck);
    await findRole("button", "Document", "click");
    const slides = namedScope(await snapshot(), deck);
    assert(slides.snapshot.includes(LEAD_FORM_FIXTURE.currentText));
    assert(!slides.snapshot.includes(text));
    assert.equal(await postCount("reports.saveDraft"), 0);
    await command(["click", await scopedRef(VIEW_MODE, "link", "Report")]);
    await command(["wait", "--url", `**${path}`]);
    assert.equal(new URL(await getUrl()).pathname, path);
    assert.equal(new URL(await getUrl()).search, "");
    await continueToWriteStep();
    await waitScope(ADD_FORM);
    await waitClosed({ role: "region", name: "Unsaved update recovery" });
    assert.equal(await inputValue(ADD_FORM, ENTRY_TEXT), text);
    assert.equal(scopeCount(await snapshot(), "region", "Unsaved update recovery"), 0);
    await clearEntry();
    await command(["press", "Escape"]);
    await waitClosed(ADD_FORM);
    await reload();
    await continueToWriteStep();
    await waitButton(WEEKLY_EDIT);
    const persisted = await snapshot();
    assert(persisted.snapshot.includes(LEAD_FORM_FIXTURE.currentText));
    assert(!persisted.snapshot.includes(text));
    assert.equal(scopeCount(persisted, "form", ADD_FORM.name), 0);
    assert.equal(refsByRole(persisted, "button", statusName(text)).length, 0);
    assert.equal(await postCount("reports.saveDraft"), 0);
  });
}
