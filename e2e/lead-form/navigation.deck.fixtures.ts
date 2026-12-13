import assert from "node:assert/strict";

import { draftSaveSchema } from "@weeklyreport/shared";
import superjson from "superjson";

import {
  command,
  findRole,
  getAttr,
  getText,
  isVisible,
  refsByRole,
  snapshot,
  waitText,
} from "./browser.js";
import {
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitButton,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import {
  assertAttribute,
  assertNoEditors,
  assertScope,
  counter,
  DECK_NAME,
  FOREIGN_SUPPORT,
  namedRefs,
  OVERVIEW_WRITE_CONTROL,
  roleRef,
  trackedRequests,
} from "./navigation.fixtures.js";

const EXIT_FULLSCREEN = "Exit fullscreen";
const ENTER_FULLSCREEN = "Enter fullscreen";
const ARIA_PRESSED = "aria-pressed";
const ARIA_EXPANDED = "aria-expanded";

function record(value: unknown): Record<string, unknown> {
  assert.ok(
    typeof value === "object" && value !== null && !Array.isArray(value),
  );
  return value as Record<string, unknown>;
}

function observedSaveInput(
  request: Awaited<ReturnType<typeof trackedRequests>>[number],
) {
  assert.ok(typeof request.postData === "string");
  const procedurePath = decodeURIComponent(new URL(request.url).pathname);
  const procedures = procedurePath.split("/trpc/").at(1)?.split(",");
  assert.ok(procedures);
  const index = procedures.indexOf("reports.saveDraft");
  assert.ok(index !== -1);
  const batch = record(JSON.parse(request.postData) as unknown);
  const envelope = record(batch[String(index)]);
  return record(superjson.parse(JSON.stringify(envelope)));
}

export async function assertOwnSavePayload(marker: string): Promise<void> {
  const requests = (await trackedRequests()).filter(
    ({ url, method, status }) =>
      method === "POST" && status === 200 && url.includes("reports.saveDraft"),
  );
  assert.ok(requests.length > 0, "A real draft-save POST must be acknowledged");
  for (const request of requests) {
    const input = observedSaveInput(request);
    const parsed = draftSaveSchema.safeParse(input);
    assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
    const payload = parsed.data;
    assert.equal(
      payload.reportSectionId,
      "a0000000-0000-4000-8000-000000000401",
    );
    assert.ok(
      payload.items.some(
        (item) =>
          item.text === marker &&
          item.type === "current" &&
          item.activityId !== null &&
          item.activityId !== undefined &&
          item.projectId === null,
      ),
    );
    assert.ok(payload.risks.length > 0 && payload.decisions.length > 0);
    assert.ok(
      payload.decisions.every(
        (decision) => decision.owner === LEAD_FORM_FIXTURE.leadName,
      ),
    );
    const sent = JSON.stringify(input);
    for (const foreign of [
      LEAD_FORM_FIXTURE.foreignText,
      FOREIGN_SUPPORT.risk,
      FOREIGN_SUPPORT.decision,
      ...FOREIGN_SUPPORT.ids,
      ...Object.values(LEAD_FORM_FIXTURE.privateStrings),
      "foreign:",
    ]) {
      assert.equal(
        sent.includes(foreign),
        false,
        `Foreign data sent: ${foreign}`,
      );
    }
  }
}

// "+ Risk or decision" inside the unit opens one inline form (Risk by default).
export async function addRecoveryRisk(text: string): Promise<void> {
  const unit = {
    role: "article",
    name: `Activity ${LEAD_FORM_FIXTURE.activityName}`,
  };
  await command([
    "click",
    await scopedRef(unit, "button", "+ Risk or decision"),
  ]);
  const form = {
    role: "form",
    name: `Add risk to ${LEAD_FORM_FIXTURE.activityName}`,
  };
  await waitScope(form);
  await command(["fill", await scopedRef(form, "textbox", "Risk"), text]);
  await command([
    "click",
    await scopedRef(form, "button", "+ Add impact and mitigation"),
  ]);
  await command([
    "fill",
    await scopedRef(form, "textbox", "Impact"),
    "E2E editing recovery impact",
  ]);
  await command([
    "fill",
    await scopedRef(form, "textbox", "Mitigation"),
    "E2E editing recovery mitigation",
  ]);
  await command(["click", await scopedRef(form, "button", "Save risk")]);
}

export async function assertOverviewEditingUnavailable(): Promise<void> {
  const data = await snapshot();
  assert.ok(
    scopeSnapshot(data, "region", "Status overview").snapshot.includes(
      LEAD_FORM_FIXTURE.currentText,
    ),
  );
  assert.equal(
    namedRefs(
      data,
      "button",
      (name) =>
        OVERVIEW_WRITE_CONTROL.test(name) || name.startsWith("+ Risk or"),
    ).length,
    0,
  );
  assert.equal(scopeCount(data, "group", /^How did it go\? /u), 0);
  await assertNoEditors();
}

export async function focusDeckArrowControl(): Promise<void> {
  const deck = scopeSnapshot(await snapshot(), "group", DECK_NAME);
  const controls = ["Previous slide", "Next slide"].flatMap((name) =>
    refsByRole(deck, "button", name),
  );
  const observed = await Promise.all(
    controls.map(async (ref) => ({
      ref,
      disabled: await getAttr(ref, "disabled"),
    })),
  );
  const enabled = observed.find(({ disabled }) => disabled === null);
  assert.ok(enabled, "Presentation must have an enabled carousel control");
  await command(["focus", enabled.ref]);
}

async function waitFullscreen(active: boolean): Promise<void> {
  await command([
    "wait",
    "--fn",
    `document.fullscreenElement ${active ? "!==" : "==="} null`,
  ]);
  await waitButton(active ? EXIT_FULLSCREEN : ENTER_FULLSCREEN);
}

async function fullscreenExitRef(): Promise<string> {
  await waitText("Press Esc to exit fullscreen");
  const data = await waitSnapshot(async (observed) => {
    const exits = refsByRole(observed, "button", EXIT_FULLSCREEN);
    const floating = exits.at(0);
    if (
      exits.length !== 1 ||
      refsByRole(observed, "button", ENTER_FULLSCREEN).length > 0 ||
      floating === undefined
    )
      return false;
    return (
      (await getText(floating)).trim() === "Exit" && (await isVisible(floating))
    );
  }, "Expected one visible floating Exit fullscreen control");
  const exits = refsByRole(data, "button", EXIT_FULLSCREEN);
  assert.equal(
    exits.length,
    1,
    "The fullscreen surface must expose one floating Exit control",
  );
  assert.equal(refsByRole(data, "button", ENTER_FULLSCREEN).length, 0);
  const floating = exits.at(0);
  assert.ok(floating);
  assert.equal((await getText(floating)).trim(), "Exit");
  assert.ok(await isVisible(floating));
  assert.equal(await getAttr(floating, "aria-label"), EXIT_FULLSCREEN);
  assert.equal(await getAttr(floating, ARIA_PRESSED), "true");
  return floating;
}

export async function assertFullscreenPreservesPage(
  page: number,
): Promise<void> {
  await findRole("button", ENTER_FULLSCREEN, "click");
  await waitFullscreen(true);
  await command(["click", await fullscreenExitRef()]);
  await waitFullscreen(false);
  await assertAttribute("button", ENTER_FULLSCREEN, ARIA_PRESSED, "false");
  assert.equal((await counter()).current, page);
  await findRole("button", ENTER_FULLSCREEN, "click");
  await waitFullscreen(true);
  await command(["press", "Escape"]);
  await waitFullscreen(false);
  await assertAttribute("button", ENTER_FULLSCREEN, ARIA_PRESSED, "false");
  assert.equal((await counter()).current, page);
  // Fullscreen input uses native key-only events without press synthesis.
  const toolbarToggle = await roleRef("button", ENTER_FULLSCREEN);
  await command(["focus", toolbarToggle]);
  await command(["keydown", "f"]);
  await command(["keyup", "f"]);
  await waitFullscreen(true);
  await fullscreenExitRef();
  assert.equal((await counter()).current, page);
  await command(["keydown", "f"]);
  await command(["keyup", "f"]);
  await waitFullscreen(false);
  await assertAttribute("button", ENTER_FULLSCREEN, ARIA_PRESSED, "false");
  assert.equal((await counter()).current, page);
}

export async function goToSlideWith(text: string): Promise<void> {
  const { total } = await counter();
  for (let page = 1; page <= total; page += 1) {
    if (
      namedRefs(
        await snapshot(),
        "button",
        (name) =>
          name.startsWith("Expand full details for ") &&
          name.endsWith(`: ${text}`),
      ).length > 0
    )
      return;
    assert.ok(page < total, `Presentation omitted ${text}`);
    await findRole("button", "Next slide", "click");
  }
}

export async function checkExplicitEdit(
  name: string,
  key: "Enter" | "Space",
): Promise<void> {
  const collapse = name.replace("Expand full", "Collapse full");
  const data = await snapshot();
  if (refsByRole(data, "button", name).length === 1) {
    await findRole("button", name, "click");
  }
  await assertAttribute("button", collapse, ARIA_EXPANDED, "true");
  const edits = namedRefs(
    await snapshot(),
    "button",
    (candidate) =>
      candidate.startsWith("Edit In progress: ") &&
      candidate.includes(LEAD_FORM_FIXTURE.currentText.slice(0, 40)),
  );
  assert.equal(edits.length, 1);
  const edit = edits.at(0);
  assert.ok(edit);
  await command(["focus", edit.ref]);
  await command(["press", key]);
  await waitText(`Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  await assertScope("dialog", `Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  await findRole("button", "Cancel", "click");
  await assertNoEditors();
}

export async function checkRowDisclosure(
  name: string,
  details: readonly string[] = [],
): Promise<void> {
  const collapse = name.replace("Expand full", "Collapse full");
  await findRole("button", name, "click");
  await assertAttribute("button", collapse, ARIA_EXPANDED, "true");
  const opened = await snapshot();
  for (const detail of details) assert.ok(opened.snapshot.includes(detail));
  await assertNoEditors();
  await command(["focus", await roleRef("button", collapse)]);
  await command(["press", "Escape"]);
  await assertAttribute("button", name, ARIA_EXPANDED, "false");
  await command(["focus", await roleRef("button", name)]);
  await command(["press", "Enter"]);
  await assertAttribute("button", collapse, ARIA_EXPANDED, "true");
  await command(["press", "Space"]);
  await assertAttribute("button", name, ARIA_EXPANDED, "false");
  await assertNoEditors();
}
