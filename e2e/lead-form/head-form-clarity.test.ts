import assert from "node:assert/strict";
import test from "node:test";

import { shortNameFromName } from "@weeklyreport/shared";

import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";
import { HEAD_CLARITY, prepareHeadClarity } from "../setup/head-form-clarity.js";
import { loginAsHead } from "./access.js";
import {
  command,
  findRole,
  getAttr,
  getUrl,
  headSession,
  open,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { centerControl } from "./focus.js";
import {
  oneRef,
  scopedRef,
  scopeSnapshot,
  waitButton,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import { assertMutation, assertPersistedVerdict } from "./tests/head-form-clarity-support.js";
registerE2eHooks();

async function assertReadOnly() {
  const data = await snapshot(headSession());
  assert.equal(refsByRole(data, "button", /^Approve /).length, 0);
  assert.equal(refsByRole(data, "textbox", /^Add a review comment/).length, 0);
}

async function waitEnabledButton(name: string, session: string): Promise<void> {
  await waitSnapshot(
    async (data) => {
      const [target] = refsByRole(data, "button", name);
      if (target === undefined) return false;
      return (await command(["is", "enabled", target], session)).enabled === true;
    },
    `Expected enabled button ${name}`,
    session,
  );
}

void test("Head queue Review preserves Activity anchors and one section verdict", async () => {
  const fixture = await prepareHeadClarity();
  const session = headSession();
  await loginAsHead(session);
  const href = `/head/report/${fixture.reportId}?authorId=${fixture.authorId}&scope=lead&review=1`;
  const queue = await waitSnapshot(
    async (data) => {
      for (const ref of refsByRole(data, "link", /^Review .* report section$/)) {
        if ((await getAttr(ref, "href", session)) === href) return true;
      }
      return false;
    },
    "Expected the submitted Activity-only author's Review link",
    session,
  );
  const candidates = refsByRole(queue, "link", /^Review .* report section$/);
  const links = await Promise.all(
    candidates.map(async (ref) => ({
      ref,
      href: await getAttr(ref, "href", session),
    })),
  );
  const link = links.find((entry) => entry.href === href);
  assert(link);
  await command(["network", "requests", "--clear"], session);
  await command(["click", link.ref], session);
  await waitButton(`Approve ${fixture.authorName}`, { session });
  const regionId = `report-lead-${fixture.authorId}`;
  await command(
    ["wait", "--fn", `document.activeElement?.id === ${JSON.stringify(regionId)}`],
    session,
  );
  const region = scopeSnapshot(
    await snapshot(session),
    "region",
    shortNameFromName(fixture.authorName),
  );
  assert.equal(refsByRole(region, "button", `Approve ${fixture.authorName}`).length, 1);
  assert.equal((await snapshot(session)).snapshot.includes(HEAD_CLARITY.draftRisk), false);
  const disclosure = new RegExp(
    `: ${HEAD_CLARITY.activityName} details for ${fixture.authorName}$`,
  );
  const control = oneRef(await snapshot(session), "button", disclosure);
  assert.equal(await getAttr(control, "aria-expanded", session), "false");
  assert(await getAttr(control, "aria-controls", session));
  await command(["focus", control], session);
  await command(["press", "Enter"], session);
  await waitText(HEAD_CLARITY.risk, session);
  const detailsUnavailable = new RegExp(
    `: Activity details unavailable details for ${fixture.authorName}$`,
  );
  await waitSnapshot(
    (data) => refsByRole(data, "button", detailsUnavailable).length === 1,
    `Expected Activity details unavailable for ${fixture.authorName}`,
    session,
  );
  await command(["click", oneRef(await snapshot(session), "button", detailsUnavailable)], session);
  await waitText(HEAD_CLARITY.detachedRisk, session);
  const box = oneRef(await snapshot(session), "textbox", new RegExp(HEAD_CLARITY.risk));
  await command(["fill", box, HEAD_CLARITY.comment], session);
  await command(
    [
      "click",
      await scopedRef(
        { role: "region", name: shortNameFromName(fixture.authorName) },
        { role: "button", name: new RegExp(`^Comment on ${HEAD_CLARITY.risk}`) },
        session,
      ),
    ],
    session,
  );
  await waitText(HEAD_CLARITY.comment, session);
  await assertMutation("review.comment", {
    riskId: fixture.riskId,
    text: HEAD_CLARITY.comment,
  });
  await command(
    [
      "eval",
      `(() => { const original = window.fetch; window.fetch = async (...args) => { const response = await original(...args); if (String(args[0]).includes('review.verdict')) { const body = await response.clone().json(); window.__e2eVerdictResponse = { ok: response.ok, body }; } return response; }; })()`,
    ],
    session,
  );
  await findRole("button", `Approve ${fixture.authorName}`, { action: "click", session });
  await assertMutation("review.verdict", {
    reportSectionId: fixture.sectionId,
    version: fixture.version,
    verdict: "approved",
  });
  await command(
    [
      "wait",
      "--fn",
      `window.__e2eVerdictResponse?.ok === true && !JSON.stringify(window.__e2eVerdictResponse.body).includes('"error"')`,
    ],
    session,
  );
  await assertPersistedVerdict(fixture.sectionId, fixture.version);
  await reload(session);
  await assertMutation("review.verdict", {
    reportSectionId: fixture.sectionId,
    version: fixture.version,
    verdict: "approved",
  });
});

void test("Head Read history, Slides, draft opt-in and period changes follow URL intent", async () => {
  const fixture = await prepareHeadClarity();
  const session = headSession();
  await loginAsHead(session);
  await open(`/head/report/${fixture.reportId}?authorId=${fixture.authorId}&scope=lead`, session);
  await waitButton("Review", { session });
  await waitEnabledButton("Review", session);
  await findRole("button", "Review", { action: "click", session });
  await waitButton(`Approve ${fixture.authorName}`, { session });
  await waitSnapshot(
    async () => new URL(await getUrl(session)).searchParams.get("review") === "1",
    "Review adds a history entry before returning to Read",
    session,
  );
  const read = await scopedRef(
    { role: "group", name: "Report mode" },
    { role: "button", name: "Read" },
    session,
  );
  await centerControl(read, session);
  await command(["click", read], session);
  await waitSnapshot(
    async () => !new URL(await getUrl(session)).searchParams.has("review"),
    "Read removes review intent",
    session,
  );
  await command(["back"], session);
  await waitButton(`Approve ${fixture.authorName}`, { session });
  await command(["forward"], session);
  await waitSnapshot(
    async () => !new URL(await getUrl(session)).searchParams.has("review"),
    "Read history entry",
    session,
  );
  await assertReadOnly();
  await reload(session);
  await waitText("Reporters: ", session);
  await assertReadOnly();
  await command(["back"], session);
  await waitButton(`Approve ${fixture.authorName}`, { session });
  await findRole("link", "Slides", { action: "click", session });
  await waitSnapshot(
    async () => new URL(await getUrl(session)).searchParams.get("mode") === "slides",
    "Slides navigation",
    session,
  );
  await waitScope({ role: "heading", name: /^Week .+$/u }, session);
  assert.equal(new URL(await getUrl(session)).searchParams.get("review"), "1");
  await assertReadOnly();
  await command(
    [
      "click",
      await scopedRef(
        { role: "navigation", name: "Report view" },
        { role: "link", name: "Report" },
        session,
      ),
    ],
    session,
  );
  await waitButton(`Approve ${fixture.authorName}`, { session });
  const filter = oneRef(await snapshot(session), "button", "Submitted only");
  await centerControl(filter, session);
  await command(["focus", filter], session);
  await command(["press", "Enter"], session);
  await waitSnapshot(
    (data) => refsByRole(data, "menuitem", "All sections").length === 1,
    "Section filter menu opens",
    session,
  );
  await findRole("menuitem", "All sections", { action: "click", session });

  const draftDetails = {
    role: "button",
    name: new RegExp(`: Activity details unavailable details for ${fixture.draftAuthorName}$`),
  };
  const filtered = await waitScope(draftDetails, session);
  const disclosure = oneRef(filtered, draftDetails.role, draftDetails.name);
  assert.equal(await getAttr(disclosure, "aria-expanded", session), "false");
  await centerControl(disclosure, session);
  await command(["click", disclosure], session);
  await waitText(HEAD_CLARITY.draftRisk, session);
  const draftAuthor = scopeSnapshot(
    await snapshot(session),
    "region",
    shortNameFromName(fixture.draftAuthorName),
  );
  assert.ok(draftAuthor.snapshot.includes(HEAD_CLARITY.draftRisk));
  await findRole("button", "Previous period", { action: "click", session });
  await waitSnapshot(
    async () => new URL(await getUrl(session)).pathname !== `/head/report/${fixture.reportId}`,
    "Period changed",
    session,
  );
  assert.equal(new URL(await getUrl(session)).searchParams.has("review"), false);
  await assertReadOnly();
});

for (const reportId of [
  LEAD_FORM_FIXTURE.previousReportId,
  LEAD_FORM_FIXTURE.oldestArchiveReportId,
]) {
  void test(`Head frozen ${reportId} rejects Review without mutation controls`, async () => {
    const session = headSession();
    await loginAsHead(session);
    await open(`/head/report/${reportId}?review=1`, session);
    await waitText("Review is unavailable for this report.", session);
    await waitText("Products: ", session);
    await assertReadOnly();
  });
}
