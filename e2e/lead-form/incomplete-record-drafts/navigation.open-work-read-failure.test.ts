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
  oneRef,
  OPEN_WORK_FIXTURE,
  roleText,
  scopeCount,
  scopeSnapshot,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import {
  assertFullscreenPreservesPage,
  checkExplicitEdit,
  checkRowDisclosure,
  focusDeckArrowControl,
  goToSlideWith,
} from "./navigation.deck.fixtures.js";
import {
  assertAttribute,
  assertNoEditors,
  assertNoReportWrites,
  assertScope,
  clickViewMode,
  counter,
  EARLIER_OPEN_WORK_LINE,
  namedRefs,
  openReadOnlyReport,
  roleRef,
  rowName,
  trackedRequests,
} from "./navigation.fixtures.js";

registerE2eHooks();

const OPEN_WORK_ROUTE = "**/trpc/*leadForm.openWork*";
const RETRY_OPEN_WORK = "Retry open work";
const GUIDED_NAV = { role: "navigation", name: "Weekly report steps" } as const;
const CARRY_STEP = { role: "region", name: "Review last week" } as const;
const OPEN_WORK_REGION = { role: "region", name: "Open work from earlier periods" } as const;

async function assertActiveStep(
  data: Awaited<ReturnType<typeof snapshot>>,
  step: 1 | 2,
): Promise<void> {
  if (step === 1) assert.equal(scopeCount(data, "region", "Status overview"), 0);
  const nav = scopeSnapshot(data, GUIDED_NAV.role, GUIDED_NAV.name);
  const name = step === 1 ? /^1\. Review last week/u : /^2\. Write & plan/u;
  assert.equal(await getAttr(oneRef(nav, "button", name), "aria-current"), "step");
}

async function openWorkReads() {
  return (await trackedRequests()).filter(
    ({ url, method }) => method === "GET" && url.includes("leadForm.openWork"),
  );
}

async function assertFailedRead(start: number): Promise<void> {
  const reads = (await openWorkReads()).slice(start);
  assert.ok(reads.length > 0, "Expected an aborted leadForm.openWork request before retry");
  assert.ok(
    reads.every(({ status }) => !status),
    "leadForm.openWork must fail before retry",
  );
}

async function assertSuccessfulRetry(start: number): Promise<void> {
  assert.ok(
    (await openWorkReads()).slice(start).some(({ status }) => status === 200),
    "Expected a successful leadForm.openWork read after retry",
  );
}

void test("open-work read failure on Step 1 recovers through Retry open work", async () => {
  await openReadOnlyReport("slides");
  await command(["network", "route", OPEN_WORK_ROUTE, "--abort"]);
  try {
    // Opening slides can already have read open work. Keep that history for the write guard.
    const beforeFailure = (await openWorkReads()).length;
    await clickViewMode("Report");
    await waitScope(CARRY_STEP);
    await waitScope(OPEN_WORK_REGION);
    await waitText(RETRY_OPEN_WORK);
    const failed = await snapshot();
    await assertActiveStep(failed, 1);
    const failedRegister = scopeSnapshot(failed, OPEN_WORK_REGION.role, OPEN_WORK_REGION.name);
    const retryRef = oneRef(scopeSnapshot(failedRegister, "alert"), "button", RETRY_OPEN_WORK);
    assert.equal(await isVisible(retryRef), true);
    const alertText = (await roleText(OPEN_WORK_REGION.role, OPEN_WORK_REGION.name))
      .replace(RETRY_OPEN_WORK, "")
      .trim();
    assert.ok(alertText.length > 0, "Expected open-work failure message before retry");
    const carryBeforeRetry = scopeSnapshot(failed, CARRY_STEP.role, CARRY_STEP.name);
    assert.ok(carryBeforeRetry.snapshot.includes(LEAD_FORM_FIXTURE.previousText));
    assert.equal(carryBeforeRetry.snapshot.includes(OPEN_WORK_FIXTURE.paused), false);
    await assertFailedRead(beforeFailure);
  } finally {
    await command(["network", "unroute", OPEN_WORK_ROUTE]);
  }
  const beforeRetry = (await openWorkReads()).length;
  await findRole("button", RETRY_OPEN_WORK, "click");
  const recovered = await waitSnapshot(
    (data) =>
      refsByRole(data, "button", RETRY_OPEN_WORK).length === 0 &&
      scopeCount(data, OPEN_WORK_REGION.role, OPEN_WORK_REGION.name) === 0 &&
      scopeCount(data, CARRY_STEP.role, CARRY_STEP.name) === 1 &&
      scopeSnapshot(data, CARRY_STEP.role, CARRY_STEP.name).snapshot.includes(
        OPEN_WORK_FIXTURE.paused,
      ),
    "Expected Step 1 to recover earlier open work after Retry open work",
  );
  await assertActiveStep(recovered, 1);
  const carryAfterRetry = scopeSnapshot(recovered, CARRY_STEP.role, CARRY_STEP.name);
  assert.ok(carryAfterRetry.snapshot.includes(LEAD_FORM_FIXTURE.previousText));
  assert.ok(carryAfterRetry.snapshot.includes(OPEN_WORK_FIXTURE.paused));
  await assertSuccessfulRetry(beforeRetry);
  await assertNoReportWrites();
});

void test("open-work read failure recovers through Retry open work", async () => {
  await openReadOnlyReport("slides");
  await command(["network", "route", OPEN_WORK_ROUTE, "--abort"]);
  try {
    const beforeFailure = (await openWorkReads()).length;
    await clickViewMode("Report");
    // Step 1 also shows Retry open work; advance to Step 2 to cover disclosure recovery there.
    await continueToWriteStep();
    await waitText(RETRY_OPEN_WORK);
    await assertScope("region", "Status overview");
    const failed = await snapshot();
    assert.ok(failed.snapshot.includes(LEAD_FORM_FIXTURE.currentText));
    await assertActiveStep(failed, 2);
    await assertFailedRead(beforeFailure);
  } finally {
    await command(["network", "unroute", OPEN_WORK_ROUTE]);
  }
  const beforeRetry = (await openWorkReads()).length;
  await findRole("button", RETRY_OPEN_WORK, "click");
  await waitScope(OPEN_WORK_REGION);
  // Earlier open work rests as one collapsed disclosure line with its count.
  // <summary> exposes no snapshot ref, so it is found by role and name.
  const register = scopeSnapshot(
    await waitSnapshot(
      (data) => scopeCount(data, "DisclosureTriangle", EARLIER_OPEN_WORK_LINE) === 1,
      "Expected the collapsed earlier open work disclosure",
    ),
    "region",
    "Open work from earlier periods",
  );
  const summaryName = /DisclosureTriangle "(\d+ earlier open items?)"/u.exec(
    register.snapshot,
  )?.[1];
  assert.ok(summaryName, "Missing earlier open work summary name");
  assert.ok(!register.snapshot.includes(OPEN_WORK_FIXTURE.paused));
  await findRole("DisclosureTriangle", summaryName, "click");
  await waitText(OPEN_WORK_FIXTURE.paused);
  const recovered = await snapshot();
  assert.equal(refsByRole(recovered, "button", RETRY_OPEN_WORK).length, 0);
  await assertActiveStep(recovered, 2);
  await assertSuccessfulRetry(beforeRetry);
  await assertNoReportWrites();
});

void test("empty report states explain why authoring is unavailable", async () => {
  await loginAsLead();
  await command(["network", "requests"]);
  await open(`/reporter/report/${LEAD_FORM_FIXTURE.futureReportId}?mode=slides`);
  // A week that has not opened is not found, in slides as in the document view.
  await waitText("Report not found");
  assert.equal(await roleText("heading", "Report not found"), "Report not found");
  assert.ok(
    (await snapshot()).snapshot.includes(
      "This week has not opened yet, or the link is out of date.",
    ),
  );
  assert.equal(await getAttr(await roleRef("link", "Report history"), "href"), "/reports");
  assert.equal(
    namedRefs(await snapshot(), "button", (name) =>
      /^(?:Save draft now|Retry saving draft|Submit(?: report| · \d+ to fix)?$|Add item to |\+ Add )/.test(
        name,
      ),
    ).length,
    0,
  );
  assert.equal(
    new URL(await getUrl()).pathname,
    `/reporter/report/${LEAD_FORM_FIXTURE.futureReportId}`,
  );
  await assertNoReportWrites();
});

void test("Slides density, pagination and fullscreen controls work", async () => {
  await openReadOnlyReport("slides");
  assert.deepEqual(await counter(), { current: 1, total: 1 });
  await assertAttribute("button", "Document", { attribute: "aria-pressed", value: "true" });
  await assertAttribute("button", "Previous slide", { attribute: "disabled", value: "" });
  await assertAttribute("button", "Next slide", { attribute: "disabled", value: "" });
  await findRole("button", "Presentation", "click");
  await assertAttribute("button", "Presentation", { attribute: "aria-pressed", value: "true" });
  const start = await counter();
  assert.ok(start.total > 1);
  await findRole("button", "Next slide", "click");
  assert.deepEqual(await counter(), { current: 2, total: start.total });
  await focusDeckArrowControl();
  await command(["press", "ArrowLeft"]);
  assert.equal((await counter()).current, 1);
  await focusDeckArrowControl();
  await command(["press", "ArrowLeft"]);
  assert.equal((await counter()).current, 1);
  await command(["press", "ArrowRight"]);
  assert.equal((await counter()).current, 2);
  for (let page = 2; page < start.total; page += 1) {
    await findRole("button", "Next slide", "click");
    assert.equal((await counter()).current, page + 1);
  }
  await assertAttribute("button", "Next slide", { attribute: "disabled", value: "" });
  await focusDeckArrowControl();
  await command(["press", "ArrowRight"]);
  assert.equal((await counter()).current, start.total);
  await assertFullscreenPreservesPage(start.total);
  await findRole("button", "Document", "click");
  assert.deepEqual(await counter(), { current: 1, total: 1 });
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await assertNoReportWrites();
});

void test("Slides details disclose without writing and canonical edit stays explicit", async () => {
  await openReadOnlyReport("slides");
  await checkRowDisclosure(await rowName(LEAD_FORM_FIXTURE.currentText));
  await checkRowDisclosure(await rowName(LEAD_FORM_FIXTURE.nextText));
  const risk = namedRefs(await snapshot(), "button", (name) =>
    /^.+: expand full details for (?:At risk|Blocked)$/u.test(name),
  ).at(0);
  const decision = namedRefs(await snapshot(), "button", (name) =>
    /^.+: expand full details for Decision$/u.test(name),
  ).at(0);
  assert.ok(risk);
  assert.ok(decision);
  await checkRowDisclosure(risk.name, ["Impact:", "Mitigation:"]);
  await checkRowDisclosure(decision.name, ["Impact:"]);
  await findRole("button", "Presentation", "click");
  await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
  const baseline = await counter();
  assert.ok(baseline.total > 1, "Typing guard needs a navigable deck");
  const ownName = await rowName(LEAD_FORM_FIXTURE.currentText);
  await command(["dblclick", await roleRef("button", ownName)]);
  await waitText(`Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  await assertScope("dialog", `Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  const description = await roleRef("textbox", "Description *");
  await command(["focus", description]);
  await command(["press", baseline.current < baseline.total ? "ArrowRight" : "ArrowLeft"]);
  assert.deepEqual(await counter(), baseline);
  await command(["press", "f"]);
  const typed = await command(["get", "value", await roleRef("textbox", "Description *")]);
  assert.ok(typeof typed.value === "string" && typed.value.includes("f"));
  assert.equal(refsByRole(await snapshot(), "button", "Exit fullscreen").length, 0);
  await command(["fill", await roleRef("textbox", "Description *"), LEAD_FORM_FIXTURE.currentText]);
  await findRole("button", "Cancel", "click");
  await assertNoEditors();
  await checkExplicitEdit(ownName, "Enter");
  await checkExplicitEdit(ownName, "Space");
  await reload();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await assertNoReportWrites();
});
