import assert from "node:assert/strict";
import { test } from "node:test";

import { openLeadReport } from "./access.js";
import { command, findRole, reload, waitText } from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { LEAD_FORM_FIXTURE, saveDraft } from "./helpers.js";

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
    await openLeadReport();
    await command(["set", "viewport", String(width), "900"]);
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
      const headers = [...table.querySelector('.overview-column-headings').children].map(cell=>cell.getBoundingClientRect());
      const rows = [...table.querySelectorAll('[data-testid=overview-lineage-row]')].filter(row=>row.getClientRects().length);
      return headers.length === 3 && rows.length > 0 && rows.every(row=>[...row.querySelectorAll('[data-overview-lineage-lane]')].every((cell,index)=>{
        const rect = cell.getBoundingClientRect();
        return Math.abs(rect.left-headers[index].left)<=2 && Math.abs(rect.width-headers[index].width)<=2;
      })) ? 'columns' : 'misaligned';
    })()`,
    ]);
    assert.ok(
      layout.result === "tabs" || layout.result === "columns",
      String(layout.result),
    );
    if (width === 375) assert.equal(layout.result, "tabs");
    const selector = `[data-overview-lineage-lane="current"] ${recordSelector}`;
    await command(["scrollintoview", selector]);
    const before = await bounds(selector);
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
        return {
          placed: Boolean(editor && row && rect && rowRect && rect.height >= 44 && rect.left >= rowRect.left && rect.right <= rowRect.right + 1),
          detailOpacity: detail ? getComputedStyle(detail).opacity : null,
          finePointer: matchMedia('(pointer: fine) and (hover: hover)').matches,
        };
      })()`,
    ]);
    assert.ok(placement.result && typeof placement.result === "object");
    const placementResult = placement.result as {
      placed: boolean;
      detailOpacity: string | null;
      finePointer: boolean;
    };
    assert.equal(placementResult.placed, true);
    assert.equal(
      placementResult.detailOpacity,
      placementResult.finePointer ? "0" : "1",
    );
    await command(["press", "Escape"]);
    await command([
      "wait",
      "--fn",
      "!document.querySelector('[data-overview-inline-editor]')",
    ]);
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
    await findRole("textbox", "Edit item text", "fill", { text: updatedText });
    await command(["press", "Enter"]);
    await waitText(updatedText);
    await saveDraft();
    await reload();
    await waitText(updatedText);
  });
}
