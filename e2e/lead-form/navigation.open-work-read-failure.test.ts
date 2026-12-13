import assert from "node:assert/strict";
import test from "node:test";

import { loginAsLead } from "./access.js";
import {
  command,
  findRole,
  getAttr,
  getUrl,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import {
  LEAD_FORM_FIXTURE,
  OPEN_WORK_FIXTURE,
  roleText,
  scopeCount,
  scopeSnapshot,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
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
} from "./navigation.fixtures.js";

registerE2eHooks();

void test("open-work read failure recovers through Retry open work", async () => {
  await openReadOnlyReport("slides");
  const route = "**/trpc/*leadForm.openWork*";
  await command(["network", "route", route, "--abort"]);
  try {
    await clickViewMode("Report");
    await waitText("Retry open work");
    await assertScope("region", "Status overview");
    assert.ok(
      (await snapshot()).snapshot.includes(LEAD_FORM_FIXTURE.currentText),
    );
  } finally {
    await command(["network", "unroute", route]);
  }
  await findRole("button", "Retry open work", "click");
  await waitScope({ role: "region", name: "Open work from earlier periods" });
  // Earlier open work rests as one collapsed disclosure line with its count.
  // <summary> exposes no snapshot ref, so it is found by role and name.
  const register = scopeSnapshot(
    await waitSnapshot(
      (data) =>
        scopeCount(data, "DisclosureTriangle", EARLIER_OPEN_WORK_LINE) === 1,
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
  assert.equal(
    refsByRole(await snapshot(), "button", "Retry open work").length,
    0,
  );
  await assertNoReportWrites();
});

void test("empty report states explain why authoring is unavailable", async () => {
  await loginAsLead();
  await command(["network", "requests"]);
  await open(
    `/reporter/report/${LEAD_FORM_FIXTURE.futureReportId}?mode=slides`,
  );
  await waitText("Report form unavailable");
  assert.equal(
    await roleText("heading", "Report form unavailable"),
    "Report form unavailable",
  );
  assert.ok(
    (await snapshot()).snapshot.includes(
      "This reporting period does not have an editable section for your account.",
    ),
  );
  assert.equal(
    await getAttr(await roleRef("link", "View report history →"), "href"),
    "/reports",
  );
  assert.equal(
    namedRefs(await snapshot(), "button", (name) =>
      /^(?:Save draft now|Retry saving draft|Submit(?: report)?$|Add item to |\+ Add )/.test(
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
  await assertAttribute("button", "Document", "aria-pressed", "true");
  await assertAttribute("button", "Previous slide", "disabled", "");
  await assertAttribute("button", "Next slide", "disabled", "");
  await findRole("button", "Presentation", "click");
  await assertAttribute("button", "Presentation", "aria-pressed", "true");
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
  await assertAttribute("button", "Next slide", "disabled", "");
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
    /^Expand full details for (?:At risk|Blocked):/.test(name),
  ).at(0);
  const decision = namedRefs(await snapshot(), "button", (name) =>
    name.startsWith("Expand full details for Decision:"),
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
  await command([
    "press",
    baseline.current < baseline.total ? "ArrowRight" : "ArrowLeft",
  ]);
  assert.deepEqual(await counter(), baseline);
  await command(["press", "f"]);
  const typed = await command([
    "get",
    "value",
    await roleRef("textbox", "Description *"),
  ]);
  assert.ok(typeof typed.value === "string" && typed.value.includes("f"));
  assert.equal(
    refsByRole(await snapshot(), "button", "Exit fullscreen").length,
    0,
  );
  await command([
    "fill",
    await roleRef("textbox", "Description *"),
    LEAD_FORM_FIXTURE.currentText,
  ]);
  await findRole("button", "Cancel", "click");
  await assertNoEditors();
  await checkExplicitEdit(ownName, "Enter");
  await checkExplicitEdit(ownName, "Space");
  await reload();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  await assertNoReportWrites();
});
