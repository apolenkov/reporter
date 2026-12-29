import assert from "node:assert/strict";

import { type DraftSaveInput, draftSaveSchema } from "@weeklyreport/shared";
import superjson from "superjson";

import { ACTIVITY_ID } from "../../setup/lane/overlay-items.js";
import { command, findRole, isVisible, waitText } from "../browser.js";
import { LEAD_FORM_FIXTURE, scopedRef, waitScope } from "../helpers.js";
import { counter } from "../tests/slide-deck.js";
import {
  assertAttribute,
  assertNoEditors,
  assertScope,
  DECK_NAME,
  FOREIGN_SUPPORT,
  roleRef,
  trackedRequests,
} from "./navigation.fixtures.js";

const EXIT_FULLSCREEN = "Exit slide show (Esc)";
const ENTER_FULLSCREEN = "Show full screen";
const ARIA_PRESSED = "aria-pressed";
const HTTP_OK = 200;

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function observedSaveInput(request: Awaited<ReturnType<typeof trackedRequests>>[number]) {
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

function assertOwnSectionPayload(payload: DraftSaveInput, marker: string): void {
  assert.equal(payload.reportSectionId, "a0000000-0000-4000-8000-000000000401");
  assert.ok(
    payload.items.some(
      (item) =>
        item.text === marker &&
        item.type === "current" &&
        item.projectId === ACTIVITY_ID &&
        item.activityId === null &&
        item.stageNames?.length === 0,
    ),
  );
  assert.ok(payload.risks.length > 0 && payload.decisions.length > 0);
  assert.ok(payload.decisions.every((decision) => decision.owner === LEAD_FORM_FIXTURE.leadName));
}

function assertNoForeignData(input: Record<string, unknown>): void {
  const sent = JSON.stringify(input);
  for (const foreign of [
    LEAD_FORM_FIXTURE.foreignText,
    FOREIGN_SUPPORT.risk,
    FOREIGN_SUPPORT.decision,
    ...FOREIGN_SUPPORT.ids,
    ...Object.values(LEAD_FORM_FIXTURE.privateStrings),
    "foreign:",
  ]) {
    assert.equal(sent.includes(foreign), false, `Foreign data sent: ${foreign}`);
  }
}

export async function assertOwnSavePayload(marker: string): Promise<void> {
  const requests = (await trackedRequests()).filter(
    ({ url, method, status }) =>
      method === "POST" && status === HTTP_OK && url.includes("reports.saveDraft"),
  );
  assert.ok(requests.length > 0, "A real draft-save POST must be acknowledged");
  for (const request of requests) {
    const input = observedSaveInput(request);
    const parsed = draftSaveSchema.safeParse(input);
    assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
    assertOwnSectionPayload(parsed.data, marker);
    assertNoForeignData(input);
  }
}

// "+ Risk" inside the unit opens the inline risk form with details expanded.
export async function addRecoveryRisk(text: string): Promise<void> {
  const unit = {
    role: "article",
    name: `Product ${LEAD_FORM_FIXTURE.activityName}`,
  };
  await command(["click", await scopedRef(unit, "button", { name: "+ Risk" })]);
  const form = {
    role: "form",
    name: `Add risk to ${LEAD_FORM_FIXTURE.activityName}`,
  };
  await waitScope(form);
  await command(["fill", await scopedRef(form, "textbox", { name: "Risk" }), text]);
  await command([
    "fill",
    await scopedRef(form, "textbox", { name: "Impact" }),
    "E2E editing recovery impact",
  ]);
  await command([
    "fill",
    await scopedRef(form, "textbox", { name: "Mitigation" }),
    "E2E editing recovery mitigation",
  ]);
  await command(["click", await scopedRef(form, "button", { name: "Save" })]);
}

export async function focusDeck(): Promise<void> {
  await command(["focus", '[data-testid="slides-deck"]']);
}

async function waitFullscreen(active: boolean): Promise<void> {
  await command(["wait", "--fn", `document.fullscreenElement ${active ? "!==" : "==="} null`]);
}

// The bar of the show is inside the deck; the toolbar button stays behind it.
async function fullscreenExitRef(): Promise<string> {
  await waitFullscreen(true);
  const exit = await scopedRef({ role: "group", name: DECK_NAME }, "button", {
    name: EXIT_FULLSCREEN,
  });
  assert.ok(await isVisible(exit));
  return exit;
}

async function assertShowClosed(page: number): Promise<void> {
  await waitFullscreen(false);
  await assertAttribute("button", ENTER_FULLSCREEN, { attribute: ARIA_PRESSED, value: "false" });
  assert.equal((await counter()).current, page);
}

export async function assertFullscreenPreservesPage(page: number): Promise<void> {
  const { total } = await counter();
  const position = `Slide ${String(page)}\u00A0of\u00A0${String(total)}`;
  await findRole("button", ENTER_FULLSCREEN, { action: "click" });
  const exit = await fullscreenExitRef();
  await waitText(position);
  await command(["click", exit]);
  await assertShowClosed(page);
  await findRole("button", ENTER_FULLSCREEN, { action: "click" });
  await waitFullscreen(true);
  await command(["press", "Escape"]);
  await assertShowClosed(page);
  // Fullscreen input uses native key-only events without press synthesis.
  const toolbarToggle = await roleRef("button", ENTER_FULLSCREEN);
  await command(["focus", toolbarToggle]);
  await command(["keydown", "f"]);
  await command(["keyup", "f"]);
  await fullscreenExitRef();
  await waitText(position);
  await command(["keydown", "f"]);
  await command(["keyup", "f"]);
  await assertShowClosed(page);
}

export async function checkExplicitEdit(name: string, key: "Enter" | "Space"): Promise<void> {
  await command(["focus", await roleRef("button", name)]);
  await command(["press", key]);
  await waitText(`Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  await assertScope("dialog", `Edit item — ${LEAD_FORM_FIXTURE.productName}`);
  await findRole("button", "Cancel", { action: "click" });
  await assertNoEditors();
}
