import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "../access.js";
import { command, findRole, reload, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { continueToWriteStep, editTextName, LEAD_FORM_FIXTURE, saveDraft } from "../helpers.js";
import { emulateTouchProfile } from "../overview/touch-profile.js";

registerE2eHooks();

const recordName = editTextName(LEAD_FORM_FIXTURE.currentText, { priority: true });
const recordSelector = `.overview-record-trigger[aria-label=${JSON.stringify(recordName)}]`;

async function bounds(selector: string) {
  const measurement = await command([
    "eval",
    `(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    const row = document.querySelector(${JSON.stringify(selector)}).closest('[data-overview-item-preview]');
    const status = row.querySelector('[data-overview-status-action]').getBoundingClientRect();
    return [rect.x, rect.y, rect.width, rect.height, status.x, status.y, status.width, status.height];
  })()`,
  ]);
  assert.ok(
    Array.isArray(measurement.result) &&
      measurement.result.every((value) => typeof value === "number"),
  );
  return measurement.result;
}

async function checkRecordActions(selector: string, visible: boolean): Promise<void> {
  const controls = await command([
    "eval",
    `(() => {
      const row = document.querySelector(${JSON.stringify(selector)})?.closest('[data-overview-item-preview]');
      const exposed = element => Boolean(element && element.getClientRects().length === 1 &&
        getComputedStyle(element).opacity === '1' && getComputedStyle(element).visibility === 'visible');
      const menu = row?.querySelector('.overview-status-buttons [aria-haspopup=menu]');
      const pencil = row?.querySelector('[data-overview-detail-action]');
      const mark = row?.querySelector('[data-overview-status-action]');
      const right = element => element.getBoundingClientRect().right;
      return {
        status: exposed(mark),
        statusLast: Boolean(mark && menu && pencil &&
          menu === mark && row.querySelectorAll('.overview-status-buttons [aria-haspopup=menu]').length === 1 &&
          right(pencil) <= mark.getBoundingClientRect().left &&
          Math.abs(right(row) - right(mark)) <= 1),
        present: Boolean(pencil && menu),
        pencil: exposed(pencil),
        menu: exposed(menu),
      };
    })()`,
  ]);
  assert.deepEqual(controls.result, {
    status: true,
    statusLast: true,
    present: true,
    pencil: visible,
    menu: true,
  });
}

async function assertCoarsePointer(): Promise<void> {
  const touchProfile = await command([
    "eval",
    "({coarse:matchMedia('(pointer: coarse)').matches, noHover:matchMedia('(hover: none)').matches, anyCoarse:matchMedia('(any-pointer: coarse)').matches, touchPoints:navigator.maxTouchPoints, userAgent:navigator.userAgent})",
  ]);
  assert.ok(
    typeof touchProfile.result === "object" &&
      touchProfile.result !== null &&
      ((touchProfile.result as { coarse?: boolean }).coarse === true ||
        (touchProfile.result as { noHover?: boolean }).noHover === true),
    JSON.stringify(touchProfile.result),
  );
}

async function assertInlineEditorPlacement(): Promise<void> {
  const placement = await command([
    "eval",
    `(() => {
        const editor = document.querySelector('[data-overview-inline-editor]');
        const row = editor?.closest('[data-overview-item-preview]');
        const rect = editor?.getBoundingClientRect();
        const rowRect = row?.getBoundingClientRect();
        const detail = row?.querySelector('[data-overview-detail-action]');
        const detailRect = detail?.getBoundingClientRect();
        const editorRect = rect;
        const overlaps = Boolean(detailRect && editorRect && detailRect.left < editorRect.right && detailRect.right > editorRect.left && detailRect.top < editorRect.bottom && detailRect.bottom > editorRect.top);
        const detailStyle = detail ? getComputedStyle(detail) : null;
        return {
          placed: Boolean(editor && row && rect && rowRect && rect.height >= 44 && rect.left >= rowRect.left && rect.right <= rowRect.right + 1),
          editorUnobstructed: !overlaps || detailStyle?.pointerEvents === 'none',
          detailVisibility: detailStyle?.visibility ?? null,
          detailHitTest: detailStyle?.pointerEvents ?? null,
          detailBoxes: detail?.getClientRects().length,
        };
      })()`,
  ]);
  assert.ok(placement.result && typeof placement.result === "object");
  const placementResult = placement.result as {
    placed: boolean;
    editorUnobstructed: boolean;
    detailVisibility: string | null;
    detailHitTest: string | null;
    detailBoxes: number;
  };
  assert.equal(placementResult.placed, true);
  assert.equal(placementResult.editorUnobstructed, true);
  // A hidden pencil keeps the status in its column without taking input.
  assert.equal(placementResult.detailVisibility, "hidden");
  assert.equal(placementResult.detailHitTest, "none");
  assert.equal(placementResult.detailBoxes, 1);
}

async function assertEscapeRestoresRecord(selector: string): Promise<void> {
  await command(["press", "Escape"]);
  await command(["wait", "--fn", "!document.querySelector('[data-overview-inline-editor]')"]);
  const restored = await command([
    "eval",
    `document.querySelector(${JSON.stringify(selector)})?.textContent?.includes(${JSON.stringify(LEAD_FORM_FIXTURE.currentText)}) ?? false`,
  ]);
  assert.equal(restored.result, true);
  const restoredBounds = await bounds(selector);
  assert.ok(typeof restoredBounds[0] === "number" && restoredBounds[0] >= 0);
}

async function checkInputs(
  width: number,
  selector: string,
  before: Awaited<ReturnType<typeof bounds>>,
) {
  if (width === 375) {
    const touchAction = await command([
      "eval",
      `(() => {
      const row = document.querySelector(${JSON.stringify(selector)})?.closest('[data-overview-item-preview]');
      const detail = row?.querySelector('[data-overview-detail-action]');
      const title = row?.querySelector('.overview-record-trigger');
      const discussion = row?.querySelector('[data-review-discussion]');
      const restore = row?.querySelector('[data-overview-focus^="restore:"]');
      if (!detail || !title || !discussion) return { visible: false };
      const overlaps = (a, b) => {
        const x = a.getBoundingClientRect(); const y = b.getBoundingClientRect();
        return x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top;
      };
      return {
        visible: getComputedStyle(detail).opacity === '1',
        titleUnobstructed: !overlaps(detail, title),
        textKeepsLine: title.firstElementChild.getBoundingClientRect().width >= row.getBoundingClientRect().width * 0.6,
        discussionUnobstructed: !overlaps(detail, discussion),
        restoreOnThisEditableRow: Boolean(restore),
      };
    })()`,
    ]);
    assert.deepEqual(touchAction.result, {
      visible: true,
      titleUnobstructed: true,
      textKeepsLine: true,
      discussionUnobstructed: true,
      restoreOnThisEditableRow: false,
    });
  } else {
    await command(["focus", selector]);
    await checkRecordActions(selector, true);
    assert.deepEqual(await bounds(selector), before);
    await command(["press", "Shift+Tab"]);
    await command(["hover", selector]);
    await checkRecordActions(selector, true);
    assert.deepEqual(await bounds(selector), before);
  }
}

for (const width of [1280, 1728, 375]) {
  void test(`Overview tracks, record anchor and touch targets at ${width}px`, async () => {
    if (width === 375) await command(["set", "device", "iPhone 15"]);
    await openLeadReport();
    await continueToWriteStep();
    await command(["set", "viewport", String(width), "900"]);
    const closeTouchProfile = width === 375 ? await emulateTouchProfile(width, 900) : undefined;
    try {
      await command([
        "wait",
        "--fn",
        `document.querySelector('.overview-table') && document.querySelectorAll('[data-testid=overview-lineage-row]').length > 0`,
      ]);
      const layout = await command([
        "eval",
        `(() => {
      const table = document.querySelector('.overview-table');
      if (document.documentElement.scrollWidth > innerWidth) return 'overflow';
      if (table.querySelector('[data-overview-week-tab]')) return 'tabs';
      const articles = [...table.querySelectorAll('article')].filter(article => article.getClientRects().length);
      const rows = [...table.querySelectorAll('[data-testid=overview-lineage-row]')].filter(row => row.getClientRects().length);
      const arranged = articles.length > 0 && articles.every(article => {
        const current = article.querySelector('[data-overview-lineage-lane="current"]');
        const next = article.querySelector('[data-overview-lineage-lane="next"]');
        if (!current || !next) return false;
        if (article.hasAttribute('data-lead-card')) {
          const shades = [current, next].map(lane => getComputedStyle(lane).backgroundColor);
          if (shades.includes("rgba(0, 0, 0, 0)") || shades[0] === shades[1]) return false;
        }
        const a = article.getBoundingClientRect();
        const c = current.getBoundingClientRect();
        const n = next.getBoundingClientRect();
        if (c.left < a.left - 1 || n.left < a.left - 1 || c.right > a.right + 1 || n.right > a.right + 1) return false;
        return ${String(width > 760)}
          ? Math.abs(c.top - n.top) <= 2 && c.right <= n.left + 1
          : Math.abs(c.left - n.left) <= 2 && Math.abs(c.width - n.width) <= 2 && n.top >= c.bottom - 1;
      });
      return arranged && rows.length > 0 ? 'arranged' : 'misaligned';
    })()`,
      ]);
      // The week page puts this and next week side by side; a phone stacks them.
      assert.equal(layout.result, "arranged", String(layout.result));
      const selector = `[data-overview-lineage-lane="current"] ${recordSelector}`;
      if (width === 375) await assertCoarsePointer();
      else await command(["mouse", "move", "1", "1"]);
      await command(["scrollintoview", selector]);
      const before = await bounds(selector);
      await checkRecordActions(selector, width === 375);
      await checkInputs(width, selector, before);
      await command(["click", selector]);
      await command([
        "wait",
        "--fn",
        `document.querySelector('[data-overview-inline-editor]') && !document.querySelector('[role=dialog][aria-label=Item]') && !document.querySelector('[data-slot=sheet-content]')`,
      ]);
      await assertInlineEditorPlacement();
      const longText = `${LEAD_FORM_FIXTURE.currentText} ${"long description ".repeat(12)}`;
      await findRole("textbox", "Edit item text", { action: "fill", text: longText });
      const fit = await command([
        "eval",
        `(() => {
        const editor = document.querySelector('[data-overview-inline-editor]');
        const preview = editor.closest('[data-overview-item-preview]');
        const cell = preview.querySelector('.week-record-row > div > div:first-child').getBoundingClientRect();
        const status = preview.querySelector('[data-overview-status-action]').getBoundingClientRect();
        const rect = editor.getBoundingClientRect();
        return {
          reachesCellEdge: Math.abs(rect.right - cell.right) <= 2 && Math.abs(rect.left - cell.left) <= 2,
          wide: rect.width >= ${String(before[2])} - 2,
          statusStayed: Math.abs(status.x - ${String(before[4])}) <= 1 && status.width === ${String(before[6])},
          unclipped: editor.scrollHeight <= editor.clientHeight + 1 && editor.scrollWidth <= editor.clientWidth + 1,
        };
      })()`,
      ]);
      assert.deepEqual(fit.result, {
        reachesCellEdge: true,
        wide: true,
        statusStayed: true,
        unclipped: true,
      });
      await assertEscapeRestoresRecord(selector);

      await command(["click", selector]);
      await command([
        "wait",
        "--fn",
        "Boolean(document.querySelector('[data-overview-inline-editor]'))",
      ]);
      const updatedText = `${LEAD_FORM_FIXTURE.currentText} inline edit`;
      await findRole("textbox", "Edit item text", { action: "fill", text: updatedText });
      await command(["press", "Enter"]);
      await waitText(updatedText);
      await saveDraft();
      await reload();
      await continueToWriteStep();
      await waitText(updatedText);
    } finally {
      closeTouchProfile?.();
    }
  });
}
