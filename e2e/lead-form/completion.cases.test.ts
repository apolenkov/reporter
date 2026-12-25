import assert from "node:assert/strict";
import test from "node:test";

import { ROLE_LABEL } from "@weeklyreport/shared";

import { command, findRole, getAttr, snapshot, waitText } from "./browser.js";
import {
  ANSWER,
  askQuestion,
  assertNoReportWrites,
  assertSingletonAssistantCalls,
  ASSISTANT_ROUTE,
  AVAILABILITY_ROUTE,
  openConfiguredChat,
  QUESTION,
  QUESTION_FIELD,
  RECOVERIES,
  refFor,
  revealAndWaitButton,
  signOutToLogin,
  SINGLE_AVAILABILITY_ROUTE,
  SOURCE_NAME,
  stubAssistant,
  stubAvailability,
  valueOf,
} from "./completion.fixtures.js";
import { registerE2eHooks } from "./fixtures.js";
import { LEAD_FORM_FIXTURE, scopeCount, waitButton, waitClosed, waitScope } from "./helpers.js";
import { openWeekMore, WEEK_HEADING } from "./week-page.js";

registerE2eHooks();

for (const identity of [ROLE_LABEL.lead, ROLE_LABEL.head]) {
  void test(`report chat sign-out through ${identity} clears the exchange`, async () => {
    await openConfiguredChat();
    await stubAssistant(ANSWER);
    await askQuestion();
    await waitText("E2E grounded answer");
    await findRole("heading", "E2E grounded answer", { action: "text" });
    await findRole("button", "Close", { action: "click" });
    await waitClosed({ role: "dialog", name: "Report chat" });
    await command(["network", "unroute", SINGLE_AVAILABILITY_ROUTE]);
    await command(["network", "route", AVAILABILITY_ROUTE, "--abort"]);
    await signOutToLogin();
    await findRole("link", identity, { action: "click" });
    if (identity === ROLE_LABEL.head) {
      await command(["wait", "--url", "**/head/dashboard**"]);
      // The quiet header keeps Sign out in the menu that opens from the person's name.
      await waitButton(/— Menu$/u);
      await signOutToLogin();
      await findRole("link", ROLE_LABEL.lead, { action: "click" });
    }
    await waitScope(WEEK_HEADING);
    await revealAndWaitButton("Retry report chat availability check");
    await findRole("button", "Retry report chat availability check", { action: "text" });
    await command(["network", "unroute", AVAILABILITY_ROUTE]);
    await stubAvailability("available");
    await openWeekMore();
    await findRole("button", "Open report chat", { action: "click" });
    await waitScope({ role: "dialog", name: "Report chat" });
    assert.equal(await valueOf("textbox", QUESTION_FIELD), "");
    assert.equal(scopeCount(await snapshot(), "heading", "E2E grounded answer"), 0);
    await assertSingletonAssistantCalls(1);
    await assertNoReportWrites();
  });
}

for (const warning of [
  {
    title: "Showing a bounded result",
    metadata: { truncated: true, insufficientEvidence: false },
  },
  {
    title: "Some evidence is insufficient",
    metadata: { truncated: false, insufficientEvidence: true },
  },
]) {
  void test(`report chat ${warning.title.toLowerCase()} explains its evidence`, async () => {
    await openConfiguredChat();
    assert.equal(ANSWER.kind, "ok");
    await stubAssistant({ ...ANSWER, metadata: warning.metadata });
    await askQuestion();
    await waitText(warning.title);
    await waitText("E2E grounded answer");
    await findRole("heading", "E2E grounded answer", { action: "text" });
    const source = await refFor("link", SOURCE_NAME);
    assert.equal(
      await getAttr(source, "href"),
      `/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`,
    );
    await assertSingletonAssistantCalls(1);
    await assertNoReportWrites();
  });
}

for (const recovery of RECOVERIES) {
  void test(`report chat ${recovery.outcome.kind} offers the correct read-only recovery`, async () => {
    await openConfiguredChat();
    await stubAssistant(recovery.outcome);
    await askQuestion();
    await waitText(recovery.message);
    await findRole("button", recovery.action, { action: "text" });
    assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
    if (recovery.retry) await stubAssistant(ANSWER);
    await findRole("button", recovery.action, { action: "click" });
    if (recovery.retry) {
      await waitText("E2E grounded answer");
      await findRole("heading", "E2E grounded answer", { action: "text" });
      await assertSingletonAssistantCalls(2);
    } else {
      await command([
        "wait",
        "--fn",
        "document.activeElement?.getAttribute('name') === 'question'",
      ]);
      await assertSingletonAssistantCalls(1);
    }
    assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
    await assertNoReportWrites();
  });
}

void test("report chat transport failure offers the correct read-only recovery", async () => {
  await openConfiguredChat();
  await command(["network", "route", ASSISTANT_ROUTE, "--abort"]);
  await askQuestion();
  await waitText("The assistant could not complete that search.");
  assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
  await stubAssistant(ANSWER);
  await findRole("button", "Try again", { action: "click" });
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  await assertSingletonAssistantCalls(2);
  await assertNoReportWrites();
});

void test("report chat provider rate limit offers the correct read-only recovery", async () => {
  await openConfiguredChat();
  await stubAssistant({
    kind: "provider_unavailable",
    rateLimit: { retryAfterSeconds: 1 },
  });
  await askQuestion();
  await waitText("The AI provider reached its rate limit. Try again in about 1 second.");
  assert.equal(await valueOf("textbox", QUESTION_FIELD), QUESTION);
  await stubAssistant(ANSWER);
  await findRole("button", "Try again", { action: "click" });
  await waitText("E2E grounded answer");
  await findRole("heading", "E2E grounded answer", { action: "text" });
  await assertSingletonAssistantCalls(2);
  await assertNoReportWrites();
});
