import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "../access.js";
import { command, findRole, reload, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { continueToWriteStep, LEAD_FORM_FIXTURE, saveDraft } from "../helpers.js";
import { emulateTouchProfile } from "../overview/touch-profile.js";

registerE2eHooks();

const recordName = `Edit text: ${LEAD_FORM_FIXTURE.currentText}, This week`;
const recordSelector = `.overview-record-trigger[aria-label=${JSON.stringify(recordName)}]`;

async function bounds(selector: string) {
  const measurement = await command([
    "eval",
    `(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return [rect.x,rect.y,rect.width,rect.height];
  })()`,
  ]);
  assert.ok(
    Array.isArray(measurement.result) &&
      measurement.result.every((value) => typeof value === "number"),
  );
  return measurement.result;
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
        `document.querySelector('.overview-table') && (document.querySelector('.overview-table').clientWidth < 1087) === Boolean(document.querySelector('[data-overview-week-tab]'))`,
      ]);
      const layout = await command([
        "eval",
        `(() => {
      const table = document.querySelector('.overview-table');
      if (document.documentElement.scrollWidth > innerWidth) return 'overflow';
      if (table.clientWidth < 1087) return table.querySelector('[role=tab][aria-selected=true]')?.dataset.overviewWeekTab === 'current' ? 'tabs' : 'wrong tab';
      const articles = [...table.querySelectorAll('article')].filter(article => article.getClientRects().length);
      const rows = [...table.querySelectorAll('[data-testid=overview-lineage-row]')].filter(row => row.getClientRects().length);
      const stacked = articles.length > 0 && articles.every(article => {
        const current = article.querySelector('[data-overview-lineage-lane="current"]');
        const next = article.querySelector('[data-overview-lineage-lane="next"]');
        if (!current || !next) return false;
        const a = article.getBoundingClientRect();
        const c = current.getBoundingClientRect();
        const n = next.getBoundingClientRect();
        return Math.abs(c.left - n.left) <= 2 && Math.abs(c.width - n.width) <= 2 && c.left >= a.left - 1 && c.right <= a.right + 1 && n.top >= c.bottom - 1;
      });
      return stacked && rows.length > 0 ? 'columns' : 'misaligned';
    })()`,
      ]);
      assert.ok(layout.result === "tabs" || layout.result === "columns", String(layout.result));
      if (width === 375) assert.equal(layout.result, "tabs");
      if (width === 375) {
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
      const selector = `[data-overview-lineage-lane="current"] ${recordSelector}`;
      await command(["scrollintoview", selector]);
      const before = await bounds(selector);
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
      }
      if (width > 760) {
        await command(["hover", selector]);
        assert.deepEqual(await bounds(selector), before);
      }
      await command(["click", selector]);
      await command([
        "wait",
        "--fn",
        `document.querySelector('[data-overview-inline-editor]') && !document.querySelector('[role=dialog][aria-label=Record]') && !document.querySelector('[data-slot=sheet-content]')`,
      ]);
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
          detailOpacity: detailStyle?.opacity ?? null,
          finePointer: matchMedia('(pointer: fine) and (hover: hover)').matches,
        };
      })()`,
      ]);
      assert.ok(placement.result && typeof placement.result === "object");
      const placementResult = placement.result as {
        placed: boolean;
        editorUnobstructed: boolean;
        detailOpacity: string | null;
        finePointer: boolean;
      };
      assert.equal(placementResult.placed, true);
      assert.equal(placementResult.editorUnobstructed, true);
      assert.equal(placementResult.detailOpacity, placementResult.finePointer ? "0" : "1");
      const longText = `${LEAD_FORM_FIXTURE.currentText} ${"long description ".repeat(12)}`;
      await findRole("textbox", "Edit item text", "fill", { text: longText });
      const fit = await command([
        "eval",
        `(() => {
        const editor = document.querySelector('[data-overview-inline-editor]');
        const row = editor.closest('[data-testid="overview-lineage-row"]');
        const preview = editor.closest('[data-overview-item-preview]');
        const rowStyle = getComputedStyle(row);
        const rowRect = row.getBoundingClientRect();
        const contentRight = rowRect.right - parseFloat(rowStyle.borderRightWidth) - parseFloat(rowStyle.paddingRight);
        const previewRect = preview.getBoundingClientRect();
        const rect = editor.getBoundingClientRect();
        return { reachesCellEdge: Math.abs(rect.right - contentRight) <= 2, wide: rect.width >= previewRect.width * 0.75, unclipped: editor.scrollHeight <= editor.clientHeight + 1 };
      })()`,
      ]);
      assert.deepEqual(fit.result, {
        reachesCellEdge: true,
        wide: true,
        unclipped: true,
      });
      await command(["press", "Escape"]);
      await command(["wait", "--fn", "!document.querySelector('[data-overview-inline-editor]')"]);
      const restored = await command([
        "eval",
        `document.querySelector(${JSON.stringify(selector)})?.textContent?.includes(${JSON.stringify(LEAD_FORM_FIXTURE.currentText)}) ?? false`,
      ]);
      assert.equal(restored.result, true);
      const restoredBounds = await bounds(selector);
      assert.ok(typeof restoredBounds[0] === "number" && restoredBounds[0] >= 0);

      await command(["click", selector]);
      await command([
        "wait",
        "--fn",
        "Boolean(document.querySelector('[data-overview-inline-editor]'))",
      ]);
      const updatedText = `${LEAD_FORM_FIXTURE.currentText} inline edit`;
      await findRole("textbox", "Edit item text", "fill", {
        text: updatedText,
      });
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
