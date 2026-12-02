import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "../../access.js";
import {
  type BrowserSnapshot,
  command,
  refsByRole,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  clickBackdrop,
  scopeCount,
  scopeSnapshot,
  setOffline,
  waitNotification,
} from "../../helpers.js";
import {
  ACTIVITY,
  assertModal,
  click,
  FETCH_FAILURE,
  fill,
  openSlides,
  persistedReload,
  ref,
  SAVE_ROUTE,
  type SlideRecord,
  value,
  waitNoModals,
} from "./form-controls.js";
import { createDecision, createRisk } from "./risk-decision-forms.js";
import {
  createItem,
  openSlideRecord,
  saveRequestCount,
  saveSlide,
} from "./slide-records.js";

interface SlideSaveCase {
  readonly kind: SlideRecord["kind"];
  readonly field: string;
  readonly saveLabel: string;
}

const SLIDE_SAVE_CASES: readonly SlideSaveCase[] = [
  { kind: "Item", field: "Description *", saveLabel: "Save item" },
  { kind: "Risk", field: "Risk *", saveLabel: "Save risk" },
  { kind: "Decision", field: "Decision *", saveLabel: "Save decision" },
];

async function createSlideSaveRecord(record: SlideRecord): Promise<void> {
  if (record.kind === "Item")
    await createItem(ACTIVITY, "Current", record.text);
  else if (record.kind === "Risk") await createRisk(ACTIVITY, record.text);
  else await createDecision(ACTIVITY, record.text);
}

function disabledRef(
  data: BrowserSnapshot,
  role: string,
  name: string,
): string {
  const matches = refsByRole(data, role, name);
  assert.equal(matches.length, 1, `Expected one disabled ${role}: ${name}`);
  const target = matches.at(0);
  assert.ok(target);
  assert.match(target, /^@e\d+$/);
  const refPattern = new RegExp(String.raw`\bref=${target.slice(1)}\b`);
  const lines = data.snapshot
    .split("\n")
    .filter((line) => refPattern.test(line));
  assert.equal(lines.length, 1);
  const line = lines.at(0) ?? "";
  const start = line.indexOf("[");
  const end = line.indexOf("]", start + 1);
  assert.ok(start !== -1 && end > start);
  assert.ok(
    line
      .slice(start + 1, end)
      .split(",")
      .some((attribute) => attribute.trim() === "disabled"),
  );
  return target;
}

async function clickDisabledButton(name: string): Promise<void> {
  const button = disabledRef(await snapshot(), "button", name);
  const box = await command(["get", "box", button]);
  assert.equal(typeof box.x, "number");
  assert.equal(typeof box.y, "number");
  assert.equal(typeof box.width, "number");
  assert.equal(typeof box.height, "number");
  await command([
    "mouse",
    "move",
    String(Math.round((box.x as number) + (box.width as number) / 2)),
    String(Math.round((box.y as number) + (box.height as number) / 2)),
  ]);
  await command(["mouse", "down", "left"]);
  await command(["mouse", "up", "left"]);
}

async function assertPendingSlide(
  entry: SlideSaveCase,
  modalName: string,
  revised: string,
  before: number,
): Promise<void> {
  await waitText("Saving slide changes…");
  await command([
    "wait",
    "--fn",
    "Array.from(document.getElementsByTagName('div')).some(element => element.getAttribute('role') === 'dialog' && element.getAttribute('aria-busy') === 'true')",
  ]);
  await assertModal(modalName);
  assert.equal(scopeCount(await snapshot(), "alertdialog"), 0);
  assert.equal(await value("textbox", entry.field), revised);
  const data = scopeSnapshot(await snapshot(), "dialog", modalName);
  for (const [role, name] of [
    ["textbox", entry.field],
    ["button", "Cancel"],
    ["button", "Delete"],
    ["button", "Saving…"],
  ] as const)
    disabledRef(data, role, name);
  assert.equal(await saveRequestCount(), before);
}

export function registerSlideSavesCases(): void {
  for (const entry of SLIDE_SAVE_CASES) {
    void test(`Slides ${entry.kind.toLowerCase()} save failure retains inputs and retries`, async () => {
      const text = `E2E retry ${entry.kind.toLowerCase()}`;
      const record: SlideRecord = { kind: entry.kind, parent: ACTIVITY, text };
      await openLeadReport();
      await createSlideSaveRecord(record);
      await openSlides();
      await openSlideRecord(record);
      await fill(entry.field, `${text} revised`);
      const before = await saveRequestCount();
      await command(["network", "route", SAVE_ROUTE, "--abort"]);
      try {
        await click(entry.saveLabel);
        await waitText(FETCH_FAILURE);
        await command([
          "wait",
          "--fn",
          "Array.from(document.getElementsByTagName('div')).some(element => element.getAttribute('role') === 'dialog' && element.getAttribute('aria-busy') !== 'true')",
        ]);
        assert.ok((await snapshot()).snapshot.includes(FETCH_FAILURE));
        assert.equal(await value("textbox", entry.field), `${text} revised`);
        assert.equal(
          (
            await command([
              "is",
              "enabled",
              await ref("button", entry.saveLabel),
            ])
          ).enabled,
          true,
        );
        assert.equal(await saveRequestCount(), before + 1);
      } finally {
        await command(["network", "unroute", SAVE_ROUTE]);
      }
      await saveSlide(entry.saveLabel);
      assert.equal(await saveRequestCount(), before + 2);
      await persistedReload(`${text} revised`);
      await openSlideRecord({ ...record, text: `${text} revised` });
      assert.equal(await value("textbox", entry.field), `${text} revised`);
      await click("Cancel");
      await waitNoModals();
    });
  }
  for (const entry of SLIDE_SAVE_CASES) {
    void test(`Slides ${entry.kind.toLowerCase()} pending save blocks dismissal and duplicate submission`, async () => {
      const text = `E2E pending ${entry.kind.toLowerCase()}`;
      const revised = `${text} revised`;
      const record: SlideRecord = { kind: entry.kind, parent: ACTIVITY, text };
      const modalName =
        entry.kind === "Decision"
          ? "Edit decision"
          : `Edit ${entry.kind.toLowerCase()} — ${ACTIVITY.name}`;
      await openLeadReport();
      await createSlideSaveRecord(record);
      await openSlides();
      await openSlideRecord(record);
      await fill(entry.field, revised);
      const before = await saveRequestCount();
      try {
        await setOffline(true);
        await click(entry.saveLabel);
        await assertPendingSlide(entry, modalName, revised, before);
        await command(["press", "Escape"]);
        await assertPendingSlide(entry, modalName, revised, before);
        await clickBackdrop(modalName);
        await assertPendingSlide(entry, modalName, revised, before);
        await clickDisabledButton("Cancel");
        await clickDisabledButton("Saving…");
        await command(["press", "Control+Enter"]);
        await assertPendingSlide(entry, modalName, revised, before);
      } finally {
        await setOffline(false);
      }
      await waitNotification("Slide record saved");
      await waitNoModals();
      await persistedReload(revised);
      await openSlideRecord({ ...record, text: revised });
      assert.equal(await value("textbox", entry.field), revised);
      assert.equal(await saveRequestCount(), before + 1);
      await click("Cancel");
      await waitNoModals();
    });
  }
}
