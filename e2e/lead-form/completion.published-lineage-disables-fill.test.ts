import assert from "node:assert/strict";
import test from "node:test";

import { prepareE2eData } from "../setup/lane/reset.js";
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
  ANSWER,
  ARCHIVED_FILL_HINT,
  askQuestion,
  assertNoReportWrites,
  assertSingletonAssistantCalls,
  ASSISTANT_ROUTE,
  assistantRequests,
  AVAILABILITY_ROUTE,
  availabilityFailed,
  clearRequests,
  clickScoped,
  openConfiguredChat,
  QUESTION,
  QUESTION_FIELD,
  record,
  refFor,
  requests,
  revealAndWaitButton,
  routeAvailability,
  SINGLE_AVAILABILITY_ROUTE,
  SOURCE_NAME,
  stubAssistant,
  stubAvailability,
  valueOf,
} from "./completion.fixtures.js";
import { registerE2eHooks } from "./fixtures.js";
import { assertFocused } from "./focus.js";
import {
  ARCHIVED_FILL_FIXTURE,
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  roleText,
  saveDraft,
  scopeCount,
  scopeSnapshot,
  setOffline,
  waitButton,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import { openWeekMore } from "./week-page.js";

registerE2eHooks();

void test("published lineage disables Fill from without a write", async () => {
  await openLeadReport();
  const carry = { role: "region", name: "Review last week" };
  const text = LEAD_FORM_FIXTURE.previousText;
  await waitScope(carry);
  const question = `What about it? ${text}: What about it?`;
  await clickScoped(carry, "button", question);
  await findRole("menuitem", "Continue this week", { action: "click" });
  await waitSnapshot(
    (data) =>
      refsByRole(data, "button", question).length === 0 &&
      scopeCount(data, "list", "Decided works in current draft") === 1 &&
      scopeSnapshot(data, "list", "Decided works in current draft").snapshot.includes(text),
    "Expected the answer to move the prior plan into the draft",
  );
  await continueToWriteStep();
  await waitText(text);
  await saveDraft();
  await reload();
  await continueToWriteStep();
  await revealAndWaitButton("Fill from most recent submitted period");
  await clearRequests();
  for (const name of [
    "Fill from most recent submitted period",
    "Choose past report to fill from",
  ]) {
    const ref = await refFor("button", name);
    assert.equal(await getAttr(ref, "aria-disabled"), "true");
    await command(["click", ref]);
  }
  assert.equal(scopeCount(await snapshot(), "alertdialog", /^Fill from .+\?$/u), 0);
  await assertNoReportWrites();
});

void test("Fill from without submitted history explains the disabled action", async (context) => {
  await prepareE2eData("minimal", context.signal);
  await openLeadReport();
  await continueToWriteStep();
  await waitText("Minimal editable report item");
  await clearRequests();
  await openWeekMore();
  const fillRef = await refFor("button", "Fill from most recent submitted period");
  assert.equal(await getAttr(fillRef, "aria-disabled"), "true");
  await command(["hover", fillRef]);
  await waitText("No submitted past report to fill from.");
  await command(["click", fillRef]);
  assert.equal(scopeCount(await snapshot(), "alertdialog", /^Fill from .+\?$/u), 0);
  await findRole("button", "Choose past report to fill from", { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  assert.match(await roleText("region", "Past reports"), /No submitted past reports found\./u);
  assert.equal(refsByRole(await snapshot(), "textbox", "Search reports").length, 0);
  await command(["press", "Escape"]);
  await assertNoReportWrites();
});

void test("archived-only history explains Fill from and preserves the draft after cancellation", async (context) => {
  await prepareE2eData("minimal", context.signal, "archived-fill-only");
  await openLeadReport();
  await continueToWriteStep();
  const current = "Minimal editable report item: Edit text, This week";
  await waitButton(current);
  await clearRequests();
  const archiveSwitch = "Show closed (archived) report periods";
  await openWeekMore();
  assert.equal(await getAttr(await refFor("switch", archiveSwitch), "aria-checked"), "false");
  const copy = "Fill from most recent submitted period";
  const picker = "Choose past report to fill from";
  assert.equal(await getAttr(await refFor("button", copy), "aria-disabled"), "true");
  const choose = await refFor("button", picker);
  assert.equal(await getAttr(choose, "aria-disabled"), null);
  assert.equal(await getAttr(choose, "disabled"), null);
  await command(["click", choose]);
  await waitScope({ role: "region", name: "Past reports" });
  await waitText(ARCHIVED_FILL_HINT);
  assert.equal((await roleText("region", "Past reports")).trim(), ARCHIVED_FILL_HINT);
  assert.equal(
    refsByRole(scopeSnapshot(await snapshot(), "region", "Past reports"), "button").length,
    0,
  );
  await command(["press", "Escape"]);
  await waitClosed({ role: "region", name: "Past reports" });
  await findRole("switch", archiveSwitch, { action: "click" });
  assert.equal(await getAttr(await refFor("switch", archiveSwitch), "aria-checked"), "true");
  assert.equal(await getAttr(await refFor("button", copy), "aria-disabled"), null);
  await findRole("button", picker, { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  await waitText("Latest submitted");
  const past = scopeSnapshot(await snapshot(), "region", "Past reports");
  const sources = refsByRole(past, "button");
  assert.equal(sources.length, 1);
  const source = sources.at(0);
  assert(source);
  const sourceName = await getText(source);
  assert(sourceName.includes(ARCHIVED_FILL_FIXTURE.weekLabel));
  assert.match(sourceName, /Archived/u);
  assert.match(sourceName, /Latest submitted/u);
  await command(["click", source]);
  const confirmation = {
    role: "alertdialog",
    name: `Fill from ${ARCHIVED_FILL_FIXTURE.weekLabel}?`,
  };
  await waitText(confirmation.name);
  await waitScope(confirmation);
  assert.equal(scopeCount(await snapshot(), confirmation.role, confirmation.name), 1);
  await clickScoped(confirmation, "button", "Cancel");
  await waitClosed(confirmation);
  await assertFocused(picker);
  await findRole("button", current, { action: "text" });
  await assertNoReportWrites();
  await reload();
  await continueToWriteStep();
  await waitButton(current);
  await openWeekMore();
  assert.equal(await getAttr(await refFor("switch", archiveSwitch), "aria-checked"), "false");
  await findRole("button", picker, { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  await waitText(ARCHIVED_FILL_HINT);
  await command(["press", "Escape"]);
  await waitClosed({ role: "region", name: "Past reports" });
  await findRole("switch", archiveSwitch, { action: "click" });
  assert.equal(await getAttr(await refFor("switch", archiveSwitch), "aria-checked"), "true");
  await findRole("button", picker, { action: "click" });
  await waitScope({ role: "region", name: "Past reports" });
  await waitText("Latest submitted");
  const reloaded = refsByRole(scopeSnapshot(await snapshot(), "region", "Past reports"), "button");
  assert.equal(reloaded.length, 1);
  const sameSource = reloaded.at(0);
  assert(sameSource);
  assert.equal(await getText(sameSource), sourceName);
  await command(["press", "Escape"]);
  await findRole("button", current, { action: "text" });
  await assertNoReportWrites();
});

void test("report chat availability and retry stay read-only", async () => {
  await availabilityFailed();
  await clearRequests();
  await findRole("button", "Report chat unavailable", { action: "click" });
  assert.equal(scopeCount(await snapshot(), "dialog", "Report chat"), 0);
  assert.equal((await assistantRequests()).length, 0);
  await stubAvailability("not_configured");
  const unavailable = await refFor("button", "Report chat unavailable");
  assert.equal(await getAttr(unavailable, "aria-disabled"), "true");
  await command(["hover", unavailable]);
  await waitText("Report chat is unavailable until an administrator configures AI");
  await findRole("button", "Report chat unavailable", { action: "click" });
  assert.equal(scopeCount(await snapshot(), "dialog", "Report chat"), 0);
  assert.equal((await assistantRequests()).length, 0);
  await assertNoReportWrites();
});

void test("report chat checking availability blocks opening until the check resumes", async () => {
  await availabilityFailed();
  await clearRequests();
  await routeAvailability("available");
  await setOffline(true);
  try {
    await findRole("button", "Retry report chat availability check", { action: "click" });
    await waitButton("Checking report chat availability");
    const checking = await refFor("button", "Checking report chat availability");
    assert.equal(await getAttr(checking, "aria-busy"), "true");
    assert.equal(await getAttr(checking, "aria-disabled"), "true");
    await command(["click", checking]);
    assert.equal(scopeCount(await snapshot(), "dialog", "Report chat"), 0);
    const availabilityCalls = (await requests()).filter(
      (request) => typeof request.url === "string" && request.url.includes("ai.availability"),
    );
    assert.equal(availabilityCalls.length, 0);
    assert.equal((await assistantRequests()).length, 0);
    await assertNoReportWrites();
  } finally {
    await setOffline(false);
  }
  await openWeekMore();
  await waitButton("Open report chat");
  await findRole("button", "Open report chat", { action: "text" });
  await openWeekMore();
  await findRole("button", "Open report chat", { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  await findRole("dialog", "Report chat", { action: "text" });
  assert.equal((await assistantRequests()).length, 0);
  await assertNoReportWrites();
});

void test("report chat searching disables input and prevents duplicate questions", async () => {
  await openConfiguredChat();
  await stubAssistant(ANSWER);
  await fill("Your question", QUESTION);
  await setOffline(true);
  try {
    await findRole("button", "Ask report chat", { action: "click" });
    await waitButton("Searching reports");
    const search = await refFor("button", "Searching reports");
    assert.equal(await getAttr(search, "aria-disabled"), "true");
    assert.equal(await getAttr(search, "aria-busy"), "true");
    const question = await refFor("textbox", QUESTION_FIELD);
    assert.notEqual(await getAttr(question, "disabled"), null);
    assert.equal(await getAttr(question, "aria-busy"), "true");
    await waitText("Reviewing your report context…");
    await command(["press", "Enter"]);
    assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
    await assertSingletonAssistantCalls(0);
    await assertNoReportWrites();
  } finally {
    await setOffline(false);
  }
  await waitScope({ role: "heading", name: "E2E grounded answer" });
  await findRole("heading", "E2E grounded answer", { action: "text" });
  const question = await refFor("textbox", QUESTION_FIELD);
  assert.equal(await getAttr(question, "disabled"), null);
  assert.equal(await getAttr(question, "aria-busy"), "false");
  await findRole("button", "Ask report chat", { action: "text" });
  await assertSingletonAssistantCalls(1);
  await assertNoReportWrites();
});

void test("report chat questions, clarification, retry and sources stay read-only", async () => {
  await openConfiguredChat();
  const ask = await command(["is", "enabled", await refFor("button", "Ask report chat")]);
  assert.equal(ask.enabled, false);
  await fill("Your question", " ");
  assert.equal(
    (await command(["is", "enabled", await refFor("button", "Ask report chat")])).enabled,
    false,
  );
  const question = await refFor("textbox", QUESTION_FIELD);
  assert.equal(await getAttr(question, "maxlength"), "2000");
  await fill("Your question", "x".repeat(2001));
  assert.equal((await valueOf("textbox", QUESTION_FIELD)).length, 2000);
  await stubAssistant({
    kind: "clarification_required",
    options: [{ label: LEAD_FORM_FIXTURE.productName, token: "e2e-resolution-token" }],
    total: 1,
    truncated: false,
  });
  await askQuestion();
  await waitText("I found more than one matching entity. Which one should I use?");
  await stubAssistant({ kind: "provider_unavailable" });
  await findRole("button", LEAD_FORM_FIXTURE.productName, { action: "click" });
  await waitText("The AI service is temporarily unavailable.");
  assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
  await stubAssistant(ANSWER);
  await findRole("button", "Try again", { action: "click" });
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  const answer = await roleText("dialog", "Report chat");
  assert.match(answer, /Delivery remains on track\./u);
  assert.match(answer, /The next commitment is visible\./u);
  const sources = await snapshot();
  assert.equal(scopeCount(scopeSnapshot(sources, "dialog", "Report chat"), "listitem") >= 2, true);
  const source = await refFor("link", SOURCE_NAME);
  assert.equal(
    await getAttr(source, "href"),
    `/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`,
  );
  await assertSingletonAssistantCalls(3);
  const clarification = (await assistantRequests()).at(1);
  assert(clarification && typeof clarification.postData === "string");
  const batch = record(JSON.parse(clarification.postData) as unknown);
  const input = record(record(batch["0"]).json);
  assert.equal(input.question, QUESTION);
  assert.deepEqual(input.resolutionTokens, ["e2e-resolution-token"]);
  await assertNoReportWrites();
  await findRole("button", "Close", { action: "click" });
  await waitClosed({ role: "dialog", name: "Report chat" });
  await openWeekMore();
  await findRole("button", "Open report chat", { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
  await command(["click", await refFor("link", SOURCE_NAME)]);
  await command(["wait", "--url", `**/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`]);
  await waitClosed({ role: "dialog", name: "Report chat" });
  await waitText("Published");
  await assertNoReportWrites();
  await openWeekMore();
  await findRole("button", "Open report chat", { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
});

void test("report chat reload clears its exchange while the saved draft persists", async () => {
  await openLeadReport();
  await continueToWriteStep();
  await addMarker("E2E persisted chat marker");
  await command(["network", "route", AVAILABILITY_ROUTE, "--abort"]);
  await reload();
  await continueToWriteStep();
  await revealAndWaitButton("Retry report chat availability check");
  await findRole("button", "Retry report chat availability check", { action: "text" });
  await command(["network", "unroute", AVAILABILITY_ROUTE]);
  await stubAvailability("available");
  await command(["network", "route", ASSISTANT_ROUTE, "--abort"]);
  await clearRequests();
  await openWeekMore();
  await findRole("button", "Open report chat", { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  await stubAssistant(ANSWER);
  await askQuestion();
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  await assertNoReportWrites();
  await command(["network", "unroute", SINGLE_AVAILABILITY_ROUTE]);
  await command(["network", "route", AVAILABILITY_ROUTE, "--abort"]);
  await reload();
  await continueToWriteStep();
  await waitText("E2E persisted chat marker");
  await revealAndWaitButton("Retry report chat availability check");
  await findRole("button", "Retry report chat availability check", { action: "text" });
  await command(["network", "unroute", AVAILABILITY_ROUTE]);
  await stubAvailability("available");
  await openWeekMore();
  await findRole("button", "Open report chat", { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  assert.equal(await valueOf("textbox", QUESTION_FIELD), "");
  assert.equal(scopeCount(await snapshot(), "heading", "E2E grounded answer"), 0);
  await assertNoReportWrites();
});
