import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "./access.js";
import {
  command,
  fill,
  findRole,
  getAttr,
  getText,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "./browser.js";
import {
  addMarker,
  assertNoReportWrites,
  assertStatusFocused,
  assertUnsavedStatusRetained,
  clearRequests,
  clickScoped,
  createUnsavedStatus,
  DRAFT_ROUTE,
  FILL_ROUTE,
  fillRequests,
  focusMissingCurrent,
  openFillConfirmation,
  record,
  requestOverwrite,
  requests,
  SOURCE_PRODUCT_COUNT,
  SUBMIT_BLOCKED,
  valueOf,
  waitForFilledProduct,
} from "./completion.fixtures.js";
import { registerE2eHooks } from "./fixtures.js";
import { assertFocused, centerControl } from "./focus.js";
import {
  continueToWriteStep,
  editTextName,
  LEAD_FORM_FIXTURE,
  oneRef,
  roleText,
  saveDraft,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  SERVER_UNREACHABLE,
  setOffline,
  waitButton,
  waitClosed,
  waitNotification,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import { editNames, recordRow } from "./tests/slide-deck.js";
import { assertBlockedSubmit, openReviewStep, openWeekMore, openWriteStep } from "./week-page.js";

registerE2eHooks();

async function assertReviewCount() {
  // Only the direct blocker panel has this list. Promotion groups nest inside details.
  const { result } = await command([
    "eval",
    `document.querySelectorAll('[data-testid="lead-submit-readiness"] > div > h3 ~ ul > li').length`,
  ]);
  assert(typeof result === "number" && result > 0);
  const readiness = await roleText("region", "Before you submit");
  assert.match(
    readiness,
    new RegExp(
      String.raw`\b${result} to review\. Complete the items below before submitting\.`,
      "u",
    ),
  );
  return result;
}

void test("completion guidance jumps to missing work", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await clearRequests();
  await openReviewStep();
  await assertReviewCount();
  // Only the list and the Review badge count blockers.
  const blockers = refsByRole(
    scopeSnapshot(await snapshot(), "region", "Before you submit"),
    "link",
  ).length;
  assert(blockers > 0, "The readiness list must show blockers");
  assert.equal(scopeCount(await snapshot(), "button", "What to fix"), 1);
  await findRole("heading", "Fix before submitting", { action: "text" });
  const reviewName = `Review "${LEAD_FORM_FIXTURE.carriedText}".`;
  const review = oneRef(await snapshot(), "link", reviewName);
  await centerControl(review);
  await command(["click", review]);
  await assertStatusFocused(LEAD_FORM_FIXTURE.carriedText);
  assert.match(
    await roleText("article", `Product ${LEAD_FORM_FIXTURE.carriedProductName}`),
    /Перенёс A\/B тесты на новую инфраструктуру/u,
  );
  await openReviewStep();
  await focusMissingCurrent();
  await openReviewStep();
  const data = await snapshot();
  const promotionRole = "DisclosureTriangle";
  const promotionName = /^When you submit:/u;
  assert.equal(
    scopeCount(data, promotionRole, promotionName),
    1,
    "Seed-owned unset stages must produce the disclosure",
  );
  const promotion = scopeSnapshot(data, promotionRole, promotionName);
  const quotedName = /- DisclosureTriangle ("(?:\\.|[^"\\])*")/u.exec(promotion.snapshot)?.[1];
  assert(quotedName);
  const name: unknown = JSON.parse(quotedName);
  assert(typeof name === "string");
  assert.match(await roleText(promotionRole, name), /unset statuses? will be marked On Track/u);
  assert.doesNotMatch(data.snapshot, /heading "Stages \(/u);
  await findRole(promotionRole, name, { action: "click" });
  assert.match((await snapshot()).snapshot, /Маркетинговый портал \/ DevOps/u);
  // The Risks & decisions jump link is gone: risks/decisions render inline
  // below the overview when the editor is ready, so assert them directly.
  await openWriteStep();
  const expandRisks = oneRef(await snapshot(), "button", /^Risks & Blockers \( \d+ \)$/u);
  await centerControl(expandRisks);
  await command(["click", expandRisks]);
  const expandDecisions = oneRef(await snapshot(), "button", /^Decisions \( \d+ \)$/u);
  await centerControl(expandDecisions);
  await command(["click", expandDecisions]);
  await findRole("region", "Risks & Blockers", { action: "text" });
  await findRole("region", "Decisions", { action: "text" });
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  const submit = oneRef(await snapshot(), "button", SUBMIT_BLOCKED);
  await assertBlockedSubmit(submit);
  await assertNoReportWrites();
});

void test("confirming a suggested continuation removes one blocker from the review count", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await clearRequests();
  await openReviewStep();
  const review = `Review "${LEAD_FORM_FIXTURE.carriedText}".`;
  const missingCurrent = "Product Каталог товаров needs at least one Current Week item.";
  await findRole("link", review, { action: "text" });
  await findRole("link", missingCurrent, { action: "text" });
  // Each carried item gets its own status; there is no bulk confirmation.
  assert.equal(scopeCount(await snapshot(), "button", "Confirm all as continue"), 0);
  const before = await assertReviewCount();
  await openWriteStep();
  await findRole("button", "Status not set", { action: "click" });
  await findRole("menuitem", "In progress", { action: "click" });
  await waitSnapshot(
    (observed) =>
      refsByRole(observed, "button", `Mark done: ${LEAD_FORM_FIXTURE.carriedText}`).length === 1,
    "Expected the carried item to accept a status before opening Review",
  );
  await openReviewStep();
  const data = await snapshot();
  assert.equal(refsByRole(data, "link", review).length, 0);
  // The other blocker and the end-of-form explanation stay in flow.
  await findRole("link", missingCurrent, { action: "text" });
  assert.equal(await assertReviewCount(), before - 1);
  await openReviewStep();
  await waitScope({ role: "region", name: "Section preview before submission" });
  const submit = oneRef(await snapshot(), "button", SUBMIT_BLOCKED);
  await assertBlockedSubmit(submit);
});

async function previousSprintEditName(): Promise<string> {
  const start = "Закрыли спринтовые цели команды";
  const row = await getText(await recordRow(start));
  // The slide shows the full result before the author separator.
  const from = row.indexOf(start);
  const to = row.indexOf("·", from);
  assert(from !== -1 && to > from, "Missing the previous sprint result on its slide");
  const names = await editNames(row.slice(from, to).trim());
  assert.equal(names.length, 1, "Expected one edit button for the previous sprint result");
  const [name] = names;
  assert(name);
  return name;
}

void test("Fill from previous handles cancel and persists canonical replacement", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await addMarker("E2E fill replacement marker");
  await clearRequests();
  const confirmation = await openFillConfirmation();
  await clickScoped(confirmation, "button", "Cancel");
  await waitClosed(confirmation);
  await assertFocused("Fill from most recent submitted period");
  await findRole("button", "E2E fill replacement marker: Edit text, This week", { action: "text" });
  await assertNoReportWrites();
  const replacement = await openFillConfirmation();
  await clickScoped(replacement, "button", "Replace & fill");
  await waitText("Section filled from the selected period");
  await reload();
  await continueToWriteStep();
  await waitForFilledProduct();
  await waitButton(`${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`);
  const data = await snapshot();
  assert.doesNotMatch(data.snapshot, /E2E fill replacement marker/u);
  assert.doesNotMatch(data.snapshot, /E2E own reviewer record feedback/u);
  await findRole("button", `${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`, {
    action: "text",
  });
  await findRole("link", "Slides", { action: "click" });
  const name = await previousSprintEditName();
  assert.match(name, /^Edit Done: /u);
  await findRole("button", name, { action: "click" });
  await waitScope({ role: "dialog", name: /^Edit item — /u });
  assert.equal(
    await valueOf("combobox", "Priority rank (optional — leave blank if not a priority)"),
    "",
  );
  assert.equal(await valueOf("textbox", "Next step (optional)"), "");
  await findRole("button", "Cancel", { action: "click" });
});

// The confirm button names the wait while a sent action has no connection.
const OFFLINE_CONFIRM = "Waiting for connection…";

void test("Fill from pending replacement blocks dismissal and duplicate writes", async (context) => {
  await openLeadReport();
  await continueToWriteStep();
  await saveDraft();
  await clearRequests();
  const confirmation = await openFillConfirmation();
  async function observeFocus(phase: string): Promise<void> {
    const data = await command([
      "eval",
      `(() => {
        const active = document.activeElement;
        const dialog = document.querySelector('[role="alertdialog"]');
        return {
          insideDialog: dialog !== null && dialog.contains(active),
          visible: active instanceof HTMLElement && active.checkVisibility(),
          tag: active?.tagName,
          name: active?.getAttribute('aria-label') ?? active?.textContent?.trim().slice(0, 160),
          disabled: active?.matches(':disabled'),
        };
      })()`,
    ]);
    context.diagnostic(`${phase}: ${JSON.stringify(data.result)}`);
    if (["Tab", "Shift+Tab", "Escape"].includes(phase)) {
      const focus = record(data.result);
      assert.equal(focus.insideDialog, true, `${phase}: focus left the modal`);
      assert.equal(focus.visible, true, `${phase}: focused element hidden`);
    }
  }
  await assertFocused("Cancel");
  await observeFocus("before replacement");
  try {
    await setOffline(true);
    await clickScoped(confirmation, "button", "Replace & fill");
    await waitButton(OFFLINE_CONFIRM, { busy: true });
    for (const name of ["Cancel", OFFLINE_CONFIRM]) {
      const ref = await scopedRef(confirmation, "button", { name });
      assert.notEqual(await getAttr(ref, "disabled"), null);
    }
    const confirm = await scopedRef(confirmation, "button", { name: OFFLINE_CONFIRM });
    assert.equal(await getAttr(confirm, "aria-busy"), "true");
    await observeFocus("pending before keyboard");
    for (const key of ["Tab", "Shift+Tab", "Escape"]) {
      await command(["press", key]);
      await observeFocus(key);
    }
    assert.equal(scopeCount(await snapshot(), "alertdialog", confirmation.name), 1);
    await command(["press", "Enter"]);
    await assertNoReportWrites();
  } finally {
    await setOffline(false);
  }
  // The resumed write can race the network coming back and fail once; the
  // dialog then offers the same action again, which is retried exactly once.
  await command([
    "wait",
    "--fn",
    `document.body.innerText.includes('Section filled from the selected period') || document.querySelector('[role="alertdialog"] [role="alert"]') !== null`,
    "--timeout",
    "25000",
  ]);
  const settled = await snapshot();
  const retried = scopeCount(settled, "alertdialog", confirmation.name) === 1;
  if (retried) {
    const dialog = scopeSnapshot(settled, "alertdialog", confirmation.name);
    assert.ok(scopeSnapshot(dialog, "alert").snapshot.includes(SERVER_UNREACHABLE));
    const first = await fillRequests();
    assert.equal(first.length, 1, "Only the resumed Fill may precede Retry");
    assert.ok(!first[0]?.status, "The failed Fill must have no HTTP response");
    await clickScoped(confirmation, "button", "Replace & fill");
  }
  await waitNotification("Section filled from the selected period");
  await waitClosed(confirmation);
  // Focus must return to the trigger; a failure here is a product finding, not flake.
  await assertFocused("Fill from most recent submitted period");
  await observeFocus("settled");
  const calls = await fillRequests();
  // One request, or the failed resumed write plus exactly one retry.
  assert.equal(calls.length, retried ? 2 : 1);
  await reload();
  await continueToWriteStep();
  await waitForFilledProduct();
  await waitButton(`${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`);
  await findRole("button", `${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`, {
    action: "text",
  });
});

void test("Fill from previous dirty overwrite retains input and recovers from failure", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await createUnsavedStatus();
  await clearRequests();
  await requestOverwrite();
  await clickScoped(
    { role: "alertdialog", name: "Overwrite unsaved changes?" },
    "button",
    "Cancel",
  );
  await assertUnsavedStatusRetained();
  assert.equal(
    (await requests()).filter(
      (request) => typeof request.url === "string" && request.url.includes("leadForm.fillFrom"),
    ).length,
    0,
  );
  await command([
    "network",
    "route",
    FILL_ROUTE,
    "--body",
    JSON.stringify([
      {
        error: {
          json: {
            message: "E2E fill interrupted",
            code: -32_603,
            data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
          },
        },
      },
    ]),
  ]);
  await requestOverwrite();
  await clickScoped(
    { role: "alertdialog", name: "Overwrite unsaved changes?" },
    "button",
    "Overwrite & fill",
  );
  // A server fault never reaches the screen in the server's own words.
  await waitText("Fill from failed. Try again.");
  await assertUnsavedStatusRetained();
  const failedCalls = (await requests()).filter(
    (request) => typeof request.url === "string" && request.url.includes("leadForm.fillFrom"),
  );
  assert.equal(failedCalls.length, 1, "The explicit overwrite must attempt the fill mutation");
  await command(["network", "unroute", FILL_ROUTE]);
  await requestOverwrite();
  await clickScoped(
    { role: "alertdialog", name: "Overwrite unsaved changes?" },
    "button",
    "Overwrite & fill",
  );
  await waitText("Section filled from the selected period");
  await command(["network", "unroute", DRAFT_ROUTE]);
  await reload();
  await continueToWriteStep();
  await waitForFilledProduct();
  await waitButton(`${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`);
  assert.equal(
    refsByRole(await snapshot(), "button", `Mark done: ${LEAD_FORM_FIXTURE.carriedText}`).length,
    0,
    "The unsaved status must be replaced by the filled draft",
  );
  await findRole("button", `${LEAD_FORM_FIXTURE.previousText}: Edit text, This week`, {
    action: "text",
  });
});

void test("past-report picker searches and restores focus without changing the draft", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await clearRequests();
  await openWeekMore();
  await findRole("switch", "Show closed (archived) report periods", { action: "click" });
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  await findRole("region", "Past reports", { action: "text" });
  const initial = await snapshot();
  const latest = refsByRole(initial, "button", /Latest submitted/u);
  assert.equal(latest.length, 1);
  const latestRef = latest.at(0);
  assert(latestRef);
  assert.equal(
    (await getText(latestRef)).split("\n").at(-1),
    `${SOURCE_PRODUCT_COUNT} products · 2 items · 0 risks`,
  );
  const pickerData = scopeSnapshot(initial, "region", "Past reports");
  const older = Object.entries(pickerData.refs)
    .filter(([, entry]) => entry.role === "button" && !entry.name?.includes("Latest submitted"))
    .at(-1);
  assert(older?.[1].name, "Archived seed must provide a distinct older source");
  const olderWeek = older[1].name.split(" · ").at(0);
  assert(olderWeek);
  await fill("Search reports", olderWeek);
  const filtered = await snapshot();
  assert.equal(refsByRole(filtered, "button", /Latest submitted/u).length, 0);
  assert.match(scopeSnapshot(filtered, "region", "Past reports").snapshot, /Archived/u);
  await fill("Search reports", "no matching E2E period");
  await waitText("No reports match your search.");
  await command(["press", "Escape"]);
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  assert.equal(await valueOf("textbox", "Search reports"), "");
  const picker = { role: "region", name: "Past reports" };
  const source = await scopedRef(picker, "button", {
    name: initial.refs[latestRef.slice(1)]?.name ?? "",
  });
  await command(["click", source]);
  const confirmation = { role: "alertdialog", name: /^Fill from .+\?$/u };
  await waitScope(confirmation);
  assert.equal(scopeCount(await snapshot(), "alertdialog", /^Fill from .+\?$/u), 1);
  await findRole("button", "Cancel", { action: "click" });
  await waitClosed(confirmation);
  await assertFocused("Choose past report to fill from");
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  await fill("Search reports", "no matching E2E period");
  // A press outside closes both the list and "⋯".
  await command(["click", "[data-report-heading]"]);
  await waitClosed({ role: "region", name: "Past reports" });
  assert.equal(scopeCount(await snapshot(), "region", "Past reports"), 0);
  await openWeekMore();
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  assert.equal(await valueOf("textbox", "Search reports"), "");
  await fill("Search reports", "no matching E2E period");
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitClosed({ role: "region", name: "Past reports" });
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  assert.equal(await valueOf("textbox", "Search reports"), "");
  await command(["press", "Escape"]);
  await findRole("button", editTextName(LEAD_FORM_FIXTURE.carriedText, { rank: 3 }), {
    action: "text",
  });
  await assertNoReportWrites();
});
