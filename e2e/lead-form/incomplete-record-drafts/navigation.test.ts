import assert from "node:assert/strict";
import test from "node:test";

import { loginAsLead } from "../access.js";
import {
  command,
  findRole,
  getAttr,
  getUrl,
  isVisible,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  openEntry,
  roleText,
  saveDraft,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  setOffline,
  waitButton,
  waitDraftSaved,
  waitScope,
} from "../helpers.js";
import {
  counter,
  dblclickRecord,
  editNames,
  goToSlideWith,
  openSlideWithRecords,
  readSlides,
  recordRow,
  waitSlides,
} from "../tests/slide-deck.js";
import { WEEK_HEADING } from "../week-page.js";
import { addRecoveryRisk, assertOwnSavePayload } from "./navigation.deck.fixtures.js";
import {
  ACTIVITY_ENTRY,
  ARCHIVE_NAME,
  assertAttribute,
  assertForeignSlides,
  assertForeignSupport,
  assertNoEditors,
  assertNoReportWrites,
  assertReadOnlySlide,
  assertScope,
  assertSlidePosition,
  assertVisibility,
  chooseVisibility,
  clickViewMode,
  DECK_NAME,
  namedRefs,
  openPeriodPicker,
  openReadOnlyReport,
  OVERVIEW_WRITE_CONTROL,
  PREVIOUS_PERIOD_DATE_RANGE,
  reviewRef,
  roleRef,
  SELECT_REPORTING_PERIOD,
  supportEditingNames,
  SWIPE_START_Y,
  swipeOpenPeriodListbox,
  toggleArchive,
  trackedRequests,
  viewModeRef,
  waitCompletionActions,
  waitEntryLine,
  waitForSupportingRecords,
} from "./navigation.fixtures.js";

registerE2eHooks();

void test("dev login opens the current lead report", async () => {
  await loginAsLead();
  assert.equal(new URL(await getUrl()).pathname, `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`);
  await waitScope(WEEK_HEADING);
  await continueToWriteStep();
  await assertScope("region", "Status overview");
  await open("/reporter/report");
  await command(["wait", "--url", `**/reporter/report/${LEAD_FORM_FIXTURE.reportId}`]);
  await waitScope(WEEK_HEADING);
  await open(`/reporter/report/${LEAD_FORM_FIXTURE.reportId}?mode=edit`);
  await command(["wait", "--url", `**/reporter/report/${LEAD_FORM_FIXTURE.reportId}`]);
  assert.equal(new URL(await getUrl()).searchParams.has("mode"), false);
  await continueToWriteStep();
  await waitScope({ role: "region", name: "Status overview" });
  await waitCompletionActions();
  await waitDraftSaved();
  assert.equal(scopeCount(await snapshot(), "group", "View mode"), 1);
  assert.equal(await getAttr(await viewModeRef("Report"), "aria-current"), "page");
  assert.ok(await isVisible(await viewModeRef("Slides")));
  assert.ok(await isVisible(await reviewRef()));
  assert.equal(
    refsByRole(await snapshot(), "button", "Save draft now").length,
    0,
    "Healthy drafts autosave without a manual Save action",
  );
});

void test("Report and Slides preserve the selected period and record visibility", async () => {
  await openReadOnlyReport();
  await chooseVisibility("Everyone");
  await assertVisibility("Everyone");
  const overview = await roleText("region", "Status overview");
  assert.equal(overview.includes(LEAD_FORM_FIXTURE.foreignText), false);
  await clickViewMode("Slides");
  await goToSlideWith(LEAD_FORM_FIXTURE.foreignText);
  await assertAttribute("link", "Slides", { attribute: "aria-current", value: "page" });
  assert.equal(new URL(await getUrl()).pathname, `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`);
  const selected = await counter();
  assert.ok(selected.current > 1, "Use a non-initial slide for the restoration check");
  await findRole("button", "Expand all sections", { action: "click" });
  await assertAttribute("button", "Collapse all sections", {
    attribute: "aria-expanded",
    value: "true",
  });
  await findRole("button", "Collapse all sections", { action: "click" });
  assert.deepEqual(await counter(), selected);
  await reload();
  await waitSlides();
  await waitText(LEAD_FORM_FIXTURE.foreignText);
  assert.deepEqual(await counter(), selected);
  await assertVisibility("Everyone");
  await chooseVisibility("Mine only");
  await assertVisibility("Mine only");
  assert.equal((await snapshot()).snapshot.includes(LEAD_FORM_FIXTURE.foreignText), false);
  const { current: mineSlide } = await counter();
  await clickViewMode("Report");
  await continueToWriteStep();
  await waitText("Status overview");
  await assertVisibility("Mine only");
  await findRole("button", "Previous period", { action: "click" });
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}?step=write&slide=${String(mineSlide)}`,
  ]);
  await waitText("Published");
  const history = await snapshot();
  assert.equal(namedRefs(history, "button", (name) => OVERVIEW_WRITE_CONTROL.test(name)).length, 0);
  // The verdict rail is a write control of the selected week only.
  assert.equal(scopeCount(history, "button", /^What about it\? /u), 0);
  await clickViewMode("Slides");
  await waitText("Viewing past period. This section is read-only.");
  assert.equal(
    new URL(await getUrl()).pathname,
    `/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`,
  );
  await assertSlidePosition(mineSlide);
  await assertNoReportWrites();
});

void test("repeated archive toggles never raise a React update-depth error", async () => {
  // one unreproduced "Maximum update depth exceeded" at
  // use-lead-form-chrome.ts setShowArchivePeriods; no code loop was found.
  await openReadOnlyReport();
  await findRole("button", "Previous period", { action: "click" });
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}?mode=overview&step=write`,
  ]);
  await waitText("Published");
  await command([
    "eval",
    `(() => { window.__e2eErrors = []; const original = console.error; console.error = (...args) => { window.__e2eErrors.push(args.map(String).join(' ')); original(...args); }; window.addEventListener('error', event => window.__e2eErrors.push(String(event.message))); return true; })()`,
  ]);
  const archivedOptions = async () =>
    namedRefs(await snapshot(), "option", (name) => name.includes("Archived")).length;
  for (let round = 0; round < 6; round += 1) {
    const on = round % 2 === 0;
    await toggleArchive();
    await assertAttribute("switch", ARCHIVE_NAME, { attribute: "aria-checked", value: String(on) });
    await openPeriodPicker();
    assert.equal(await archivedOptions(), on ? 4 : 0);
    await command(["press", "Escape"]);
  }
  // Toggle with the listbox open and no Escape: dismiss, focus and state race.
  for (let round = 0; round < 4; round += 1) {
    await openPeriodPicker();
    await toggleArchive();
  }
  await openPeriodPicker();
  const observed = await command(["eval", "window.__e2eErrors"]);
  assert.deepEqual(observed.result, []);
  assert.equal((await snapshot()).snapshot.includes("Maximum update depth"), false);
  await command(["press", "Escape"]);
  await assertNoReportWrites();
});

void test("period navigation and archive filters open read-only history", async () => {
  await openReadOnlyReport("slides");
  await assertAttribute("button", "Next period", { attribute: "aria-disabled", value: "true" });
  await findRole("button", "Previous period", { action: "click" });
  await waitText("Viewing past period. This section is read-only.");
  const historyUrl = new URL(await getUrl()).pathname;
  assert.equal(historyUrl, `/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`);
  await assertReadOnlySlide();
  await openPeriodPicker();
  await assertScope("listbox", "Reporting period");
  const hiddenArchive = namedRefs(await snapshot(), "option", (name) => name.includes("Archived"));
  assert.equal(hiddenArchive.length, 0);
  await command(["press", "Escape"]);
  await assertAttribute("combobox", SELECT_REPORTING_PERIOD, {
    attribute: "aria-expanded",
    value: "false",
  });
  await toggleArchive();
  await assertAttribute("switch", ARCHIVE_NAME, { attribute: "aria-checked", value: "true" });
  await openPeriodPicker();
  const archived = namedRefs(await snapshot(), "option", (name) => name.includes("Archived"));
  assert.equal(archived.length, 4);
  const oldest = archived.at(-1);
  assert.ok(oldest);
  const { current: pastSlide } = await counter();
  await findRole("option", oldest.name, { action: "click" });
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.oldestArchiveReportId}?mode=slides&slide=${String(pastSlide)}`,
  ]);
  await waitText("Viewing past period. This section is read-only.");
  await assertAttribute("button", "Previous period", { attribute: "disabled", value: "" });
  await toggleArchive();
  await assertAttribute("switch", ARCHIVE_NAME, { attribute: "aria-checked", value: "false" });
  await openPeriodPicker();
  assert.equal(
    namedRefs(await snapshot(), "option", (name) => name.includes("Archived")).length,
    1,
  );
  const { current: oldestSlide } = await counter();
  await command(["press", "Home"]);
  await command(["press", "Enter"]);
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.reportId}?mode=slides&slide=${String(oldestSlide)}`,
  ]);
  await assertSlidePosition(oldestSlide);
  await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
  await assertAttribute("button", "Next period", { attribute: "aria-disabled", value: "true" });
  await openPeriodPicker();
  const { current: currentSlide } = await counter();
  await command(["press", "ArrowDown"]);
  await command(["press", "Enter"]);
  await command([
    "wait",
    "--fn",
    `location.pathname === '/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}'`,
  ]);
  await waitText("Viewing past period. This section is read-only.");
  await assertSlidePosition(currentSlide);
  await assertNoReportWrites();
});

void test("period listbox touch swipes move between Current and read-only history", async () => {
  await openReadOnlyReport("slides");
  await command(["set", "viewport", "400", "800"]);
  // The pinned CLI starts the swipe at (200, 400); remove extra page spacing and
  // scroll the header away so that point falls well inside the open listbox.
  await command([
    "eval",
    "(() => { document.body.style.paddingTop = '0px'; scrollTo(0, 60); return true; })()",
  ]);
  await toggleArchive();
  await assertAttribute("switch", ARCHIVE_NAME, { attribute: "aria-checked", value: "true" });
  await openPeriodPicker();
  const options = namedRefs(
    scopeSnapshot(await snapshot(), "listbox", "Reporting period"),
    "option",
    () => true,
  );
  const current = options.at(0);
  const previous = options.at(1);
  assert.ok(current);
  assert.ok(current.name.includes("(Current)"));
  assert.ok(previous);
  assert.equal(previous.name, PREVIOUS_PERIOD_DATE_RANGE);
  await assertAttribute("option", current.name, { attribute: "aria-selected", value: "true" });
  const { current: beforeRight } = await counter();
  await swipeOpenPeriodListbox("right");
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}?mode=slides&slide=${String(beforeRight)}`,
  ]);
  await waitText("Viewing past period. This section is read-only.");
  await assertSlidePosition(beforeRight);
  assert.ok(await openSlideWithRecords(), "A read-only history slide must show a record");
  assert.equal(
    namedRefs(await snapshot(), "button", (name) =>
      /^(?:Save draft now|Retry saving draft|Next → Review$|What to fix$|Submit(?: report)?$|Add item to |\+ Add |Edit |Delete )/.test(
        name,
      ),
    ).length,
    0,
  );
  await assertVisibility("Mine only");
  await assertNoReportWrites();
  await command(["press", "Escape"]);
  await assertAttribute("combobox", SELECT_REPORTING_PERIOD, {
    attribute: "aria-expanded",
    value: "false",
  });
  // The lone menu moves back to the header. It must open downwards before
  // the extra spacing used to align the CLI's fixed swipe origin.
  const picker = await roleRef("combobox", SELECT_REPORTING_PERIOD);
  const { y, height } = await command(["get", "box", picker]);
  assert.ok(typeof y === "number" && typeof height === "number" && y >= 0 && y + height <= 800);
  // The read-only status line and the two-option listbox sit higher than the Current
  // listbox. Center the two rows around the fixed 400px swipe origin.
  const offset = Math.max(0, SWIPE_START_Y - y - height - 50);
  await command(["eval", `document.body.style.paddingTop = '${String(offset)}px'`]);
  await openPeriodPicker();
  const selectedPrevious = namedRefs(
    scopeSnapshot(await snapshot(), "listbox", "Reporting period"),
    "option",
    (name) => name.replace(/ Submitted$/, "") === PREVIOUS_PERIOD_DATE_RANGE,
  );
  assert.equal(selectedPrevious.length, 1);
  const previousOption = selectedPrevious.at(0);
  assert.ok(previousOption);
  assert.equal(await getAttr(previousOption.ref, "aria-selected"), "true");
  const { current: beforeLeft } = await counter();
  await swipeOpenPeriodListbox("left");
  await command([
    "wait",
    "--url",
    `**/reporter/report/${LEAD_FORM_FIXTURE.reportId}?mode=slides&slide=${String(beforeLeft)}`,
  ]);
  await assertSlidePosition(beforeLeft);
  await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
  await assertAttribute("button", "Next period", { attribute: "aria-disabled", value: "true" });
  await command(["press", "Escape"]);
  await openPeriodPicker();
  await assertAttribute("option", current.name, { attribute: "aria-selected", value: "true" });
  await command(["press", "Escape"]);
  await reload();
  await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
  await assertAttribute("button", "Next period", { attribute: "aria-disabled", value: "true" });
  await assertNoReportWrites();
});

void test("Everyone preserves foreign record read-only boundaries", async () => {
  await openReadOnlyReport("slides");
  await chooseVisibility("Everyone");
  const row = await recordRow(LEAD_FORM_FIXTURE.foreignText);
  assert.deepEqual(await editNames(LEAD_FORM_FIXTURE.foreignText), []);
  const slides = await readSlides();
  for (const privateText of Object.values(LEAD_FORM_FIXTURE.privateStrings)) {
    assert.equal(slides.includes(privateText), false);
  }
  await goToSlideWith(LEAD_FORM_FIXTURE.foreignText);
  await dblclickRecord(row);
  await assertNoEditors();
  await reload();
  await goToSlideWith(LEAD_FORM_FIXTURE.foreignText);
  await assertVisibility("Everyone");
  await assertNoReportWrites();
});

void test("Everyone saves only the Lead records and preserves foreign content", async () => {
  await openReadOnlyReport();
  await waitCompletionActions();
  await waitEntryLine();
  await waitForSupportingRecords();
  const ownEditing = supportEditingNames(await snapshot());
  assert.ok(ownEditing.length > 0);
  await chooseVisibility("Everyone");
  await assertVisibility("Everyone");
  await assertForeignSupport(ownEditing);
  await clickViewMode("Slides");
  await assertForeignSlides();
  await clickViewMode("Report");
  await continueToWriteStep();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await waitScope({ role: "region", name: "Status overview" });
  await waitCompletionActions();
  await waitEntryLine();
  const marker = "E2E Everyone own activity progress";
  await command(["network", "requests", "--clear"]);
  // Typing in the unit's entry line opens its short This week form.
  await openEntry(LEAD_FORM_FIXTURE.activityName);
  await command(["fill", await roleRef("textbox", ACTIVITY_ENTRY), marker]);
  const form = {
    role: "form",
    name: `Add item for ${LEAD_FORM_FIXTURE.activityName}, current week`,
  };
  await waitScope(form);
  await command(["click", await scopedRef(form, "button", { name: "Save" })]);
  await waitText(marker);
  await saveDraft();
  await assertOwnSavePayload(marker);
  await reload();
  await continueToWriteStep();
  await waitText(marker);
  await assertVisibility("Everyone");
  await waitForSupportingRecords();
  await assertForeignSupport(ownEditing);
  await clickViewMode("Slides");
  await assertForeignSlides();
  await goToSlideWith(marker);
});

void test("Status overview initial read failure recovers through Try again", async () => {
  await openReadOnlyReport("slides");
  const route = "**/trpc/*leadForm.statusOverview*";
  await command(["network", "route", route, "--abort"]);
  try {
    await clickViewMode("Report");
    await waitText("Status overview unavailable");
    assert.equal(
      await roleText("heading", "Status overview unavailable"),
      "Status overview unavailable",
    );
  } finally {
    await command(["network", "unroute", route]);
  }
  await findRole("button", "Try again", { action: "click" });
  await continueToWriteStep();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await assertScope("region", "Status overview");
  assert.ok(await isVisible(await roleRef("textbox", ACTIVITY_ENTRY)));
  await assertNoReportWrites();
});

void test("required Slides read failure recovers through Retry", async () => {
  await openReadOnlyReport("slides");
  const route = "**/trpc/*leadForm.byPeriod*";
  const { current: beforeFailure } = await counter();
  await command(["network", "route", route, "--abort"]);
  try {
    // The server reads the report for a document, so only an in-app transition reads it here.
    await findRole("button", "Previous period", { action: "click" });
    await command([
      "wait",
      "--url",
      `**/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}?mode=slides&slide=${String(beforeFailure)}`,
    ]);
    await waitText("Slides could not load");
    assert.ok(await isVisible(await roleRef("button", "Retry")));
  } finally {
    await command(["network", "unroute", route]);
  }
  await findRole("button", "Retry", { action: "click" });
  await waitScope({ role: "group", name: DECK_NAME });
  await waitText("Viewing past period. This section is read-only.");
  await assertNoReportWrites();
});

void test("Overview refresh failure keeps the form editable and recovers through Retry", async () => {
  await openReadOnlyReport();
  const route = "**/trpc/*leadForm.byPeriod*";
  const risk = "E2E editing read recovery risk";
  // A saved draft invalidates editor reads while the Overview remains loaded.
  await command(["network", "route", route, "--abort"]);
  try {
    await addRecoveryRisk(risk);
    await waitText("Could not refresh. Showing data as of");
    await waitButton("Retry");
    await waitButton("+ Risk");
    assert.equal(scopeCount(await snapshot(), "button", /^Retry(?:ing)? editing/), 0);
    assert.ok(
      (await trackedRequests()).some(
        ({ url, method, status }) =>
          method === "POST" && status === 200 && url.includes("reports.saveDraft"),
      ),
      "The saved risk must trigger the real editor-query invalidation",
    );
  } finally {
    await command(["network", "unroute", route]);
  }
  await command(["network", "requests", "--clear"]);
  try {
    await setOffline(true);
    await findRole("button", "Retry", { action: "click" });
    await waitButton("Retry", { busy: true });
    await waitButton("+ Risk");
  } finally {
    await setOffline(false);
  }
  await waitButton("Retry", { present: false });
  await continueToWriteStep();
  await waitButton("+ Risk");
  await assertScope("region", "Status overview");
  assert.ok(await isVisible(await roleRef("textbox", ACTIVITY_ENTRY)));
  await reload();
  await continueToWriteStep();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await clickViewMode("Slides");
  await goToSlideWith(risk);
  await assertNoReportWrites();
});
