import assert from "node:assert/strict";

import { shortItemLabel } from "../../../apps/web/src/shared/lib/format/short-label.js";
import { command, snapshot } from "../browser.js";

// Only a deck with multiple slides has a strip.
const SLIDE = '[data-testid="meeting-slide"]';
const SINGLE = '[data-testid="slides-deck"][data-slide-count="1"] [data-testid="meeting-slide"]';
const CARDS = '[data-testid="slide-strip"] button';

async function evaluate(script: string): Promise<unknown> {
  return (await command(["eval", script])).result;
}

async function centerTarget(selector: string): Promise<void> {
  const target = JSON.stringify(selector);
  await evaluate(`(() => {
    const element = document.querySelector(${target});
    if (element === null) throw new Error("Missing element " + ${target});
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    return true;
  })()`);
}

export async function waitSlides(): Promise<void> {
  await command(["wait", "--fn", `document.querySelector('${SLIDE}') !== null`]);
}

export async function counter(): Promise<{ current: number; total: number }> {
  const result = await evaluate(
    `(() => {
      const cards = [...document.querySelectorAll('${CARDS}')];
      if (!cards.length && document.querySelector('${SINGLE}')) return [1, 1];
      return [cards.findIndex((card) => card.getAttribute('aria-current') === 'true') + 1, cards.length];
    })()`,
  );
  assert.ok(Array.isArray(result), "Missing the slide strip");
  const [current, total] = result.map(Number);
  assert.ok(current !== undefined && total !== undefined && current > 0 && current <= total);
  return { current, total };
}

export async function selectSlide(number: number): Promise<void> {
  if (number === 1 && (await evaluate(`Boolean(document.querySelector('${SINGLE}'))`)) === true)
    return;
  const selector = `[data-testid="slide-card-${String(number - 1)}"]`;
  await centerTarget(selector);
  await command(["click", selector]);
}

/** Opens the first slide that shows a record; false when the deck has none. */
export async function openSlideWithRecords(): Promise<boolean> {
  await waitSlides();
  const { total } = await counter();
  for (let number = 1; number <= total; number += 1) {
    await selectSlide(number);
    if ((await command(["get", "count", "[data-record-id]"])).count !== 0) return true;
  }
  return false;
}

export async function dblclickRecord(selector: string): Promise<void> {
  await centerTarget(selector);
  await command(["dblclick", selector]);
}

async function slideText(): Promise<string> {
  return String(await evaluate(`document.querySelector('${SLIDE}')?.textContent ?? ""`));
}

/** The text of every slide of the deck, in order. */
export async function readSlides(): Promise<string> {
  await waitSlides();
  const { total } = await counter();
  const texts: string[] = [];
  for (let number = 1; number <= total; number += 1) {
    await selectSlide(number);
    texts.push(await slideText());
  }
  return texts.join("\n");
}

export async function goToSlideWith(text: string): Promise<void> {
  await waitSlides();
  const { total } = await counter();
  for (let number = 1; number <= total; number += 1) {
    await selectSlide(number);
    if ((await slideText()).includes(text)) return;
  }
  assert.fail(`No slide shows ${text}`);
}

/** The page read as [record id, row text] pairs. */
function recordRows(value: unknown): [string, string][] {
  assert(Array.isArray(value), "Missing the record rows");
  return value.filter(
    (row): row is [string, string] =>
      Array.isArray(row) && typeof row[0] === "string" && typeof row[1] === "string",
  );
}

/** The selector of the row that shows the record, after its slide is opened. */
export async function recordRow(text: string): Promise<string> {
  await goToSlideWith(text);
  // The page script only lists the rows; the match against the record happens in
  // Node, so the text never becomes part of the evaluated code.
  const rows = recordRows(
    await evaluate(
      `[...document.querySelectorAll('${SLIDE} [data-record-id]')].map((row) => [row.dataset.recordId ?? null, row.textContent ?? ""])`,
    ),
  );
  const [hit] = rows.filter(([, rowText]) => rowText.includes(text));
  assert(hit, `No row shows ${text}`);
  return `[data-record-id="${hit[0]}"]`;
}

/** The names of the edit buttons of one record on the slide that is open. */
export async function editNames(text: string): Promise<string[]> {
  const excerpt = `: ${shortItemLabel(text)}`;
  return Object.values((await snapshot()).refs).flatMap(({ role, name }) =>
    role === "button" && name?.startsWith("Edit ") === true && name.endsWith(excerpt) ? [name] : [],
  );
}

export async function editName(text: string): Promise<string> {
  await goToSlideWith(text);
  const names = await editNames(text);
  assert.equal(names.length, 1, `Expected one edit button for ${text}`);
  const [name = ""] = names;
  return name;
}
