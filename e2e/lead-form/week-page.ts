import assert from "node:assert/strict";

import { command, getAttr, refsByRole, snapshot } from "./browser.js";

/** The quiet title of the lead week page, on the report and on the slides. */
export const WEEK_HEADING = { role: "heading", name: /^Week of .+$/u } as const;

const MORE_MENU = '[data-testid="lead-week-more"]';

/** Slides has no "⋯": it shows the same controls in the open, so there is nothing to toggle. */
async function toggleWeekMore(open: boolean, session?: string): Promise<void> {
  const state = String(open);
  const isOpen = `(document.querySelector('${MORE_MENU}')?.open ?? ${state}) === ${state}`;
  const already = await command(["eval", isOpen], session);
  if (already.result === true) return;
  const summary = `${MORE_MENU} > summary`;
  await command(["scrollintoview", summary], session);
  await command(["click", summary], session);
  await command(["wait", "--fn", isOpen], session);
}

/**
 * Opens "⋯", where the week page keeps its rare actions, as a person does.
 * The hover hint of the control pressed last can cover the menu; Radix keeps it
 * while the pointer may be heading for it, so the second move closes it.
 */
export async function openWeekMore(session?: string): Promise<void> {
  await toggleWeekMore(true, session);
  for (const point of ["1", "2"]) await command(["mouse", "move", point, point], session);
}

/** Closes "⋯" so it does not cover the controls under it. */
export async function closeWeekMore(session?: string): Promise<void> {
  await toggleWeekMore(false, session);
}

const REVIEW_STEP = '[data-guided-step="preview"]';

// The week header stays on top while the steps scroll away under it.
async function openTab(selector: string, session?: string): Promise<void> {
  await command(["scrollintoview", selector], session);
  await command(["click", selector], session);
}

/** Opens unfinished work and the closed history below it. */
export async function openCarryStep(session?: string): Promise<void> {
  await openTab('[data-guided-step="carry"]', session);
}

/** Opens the Review tab of the week page. */
export async function openReviewStep(session?: string): Promise<void> {
  await openTab(REVIEW_STEP, session);
}

const WRITE_STEP = '[data-guided-step="write"]';

/** Opens the This-and-next tab, where the week's records are edited. */
export async function openWriteStep(session?: string): Promise<void> {
  await openTab(WRITE_STEP, session);
}

export async function assertBlockedSubmit(submit: string): Promise<void> {
  assert.equal(await getAttr(submit, "aria-disabled"), "false");
  await command(["click", submit]);
  await command([
    "wait",
    "--fn",
    "document.activeElement === document.querySelector('[data-blocking-issues] > li')",
  ]);
  const data = await snapshot();
  assert.equal(refsByRole(data, "dialog").length, 0);
  assert.equal(refsByRole(data, "alertdialog").length, 0);
}

export const TARGET_PROBLEMS = `(() => {
  const root = document.documentElement;
  const problems = [];
  if (root.scrollWidth > root.clientWidth) problems.push('page scrolls sideways: ' + root.scrollWidth);
  const controls = document.querySelectorAll(
    '.lead-week-header button, .lead-week-header a, .lead-week-actions summary, [data-guided-step], [data-fold-all]',
  );
  const fold = document.querySelector('[data-fold-all]')?.getBoundingClientRect();
  if (fold?.width) problems.push('wide fold action visible on a phone');
  if (!document.querySelector('.phone-unit-heading [data-unit-collapse]')?.checkVisibility()) {
    problems.push('missing phone disclosure');
  }
  for (const element of controls) {
    if (!element.checkVisibility()) continue;
    const box = element.getBoundingClientRect();
    const name = element.getAttribute('aria-label') || element.textContent.trim();
    if (element.hasAttribute('data-guided-step') && fold &&
        box.left < fold.right && box.right > fold.left &&
        box.top < fold.bottom && box.bottom > fold.top) {
      problems.push(name + ' overlaps the fold action');
    }
    if (box.width < 43.5 || box.height < 43.5) problems.push(name + ' is smaller than 44px');
    if (box.left < 0 || box.right > root.clientWidth + 1) problems.push(name + ' leaves the screen');
  }
  return problems.join('; ');
})()`;

export const FIRST_FIELD_TOP = `(() => {
  const fields = [...document.querySelectorAll('[data-testid=lead-completion-scrollport] :is(textarea, input)')];
  const field = fields.find(element => element.checkVisibility());
  return field ? Math.round(field.getBoundingClientRect().top) : -1;
})()`;

/** Verify the visible priority and the complete accessible description together. */
export function phonePriorityCheck(percent: number, priorityLabel: string): string {
  return `(() => {
    document.documentElement.style.fontSize = '${percent}%';
    const entries = [...document.querySelectorAll('.phone-week-record button[data-priority="true"]')]
      .filter(entry => entry.checkVisibility());
    return entries.length > 0 && entries.every(entry => {
      const status = entry.nextElementSibling;
      if (!status?.matches('[data-record-status]') || !status.checkVisibility()) return false;
      const stages = status.nextElementSibling;
      const titles = [...entry.querySelectorAll('svg title')];
      if (!titles.every(title => title.closest('[aria-hidden="true"]'))) return false;
      const names = titles.map(title => title.textContent);
      if (!status.id || !stages?.id || status.id === stages.id || !names.length) return false;
      if (entry.getAttribute('aria-describedby') !== status.id + ' ' + stages.id) return false;
      if (stages.textContent !== names.join(', ')) return false;
      const [word, priority] = status.innerText.trim().split(' · ');
      if (!word || priority !== ${JSON.stringify(priorityLabel)}) return false;
      const range = document.createRange();
      range.selectNodeContents(status);
      const mark = range.getBoundingClientRect();
      return mark.width > 0 && mark.height > 0 && mark.left >= 0 && mark.right <= innerWidth &&
        mark.top >= entry.getBoundingClientRect().bottom;
    });
})()`;
}

// The demo reviewer's three words may wrap, but must not collapse to one letter per line.
export const PHONE_COMMENT_FITS = `(() => {
  const comment = document.querySelector('[data-testid="lead-review-feedback"] ul[aria-label="Reviewer comments"] li');
  const row = comment?.firstElementChild;
  const author = row?.firstElementChild;
  const date = row?.lastElementChild;
  if (!author?.textContent.trim() || !date?.textContent.trim() || author === date) return false;
  const box = author.getBoundingClientRect();
  const time = date.getBoundingClientRect();
  return box.width > 0 && time.width > 0 && box.height <= 3 * parseFloat(getComputedStyle(author).lineHeight) + 1 &&
    row.scrollWidth <= row.clientWidth + 1 && Math.max(box.right, time.right) <= innerWidth &&
    (box.bottom <= time.top + 1 || box.right <= time.left + 1);
})()`;

export async function openPhoneProduct(productName: string): Promise<void> {
  const product = JSON.stringify(productName);
  const card = `[...document.querySelectorAll('main .phone-unit-heading [data-unit-collapse]')]
    .find(button => button.textContent.includes(${product}))`;
  await command(["wait", "--fn", `Boolean(${card})`]);
  if (
    (await command(["eval", `${card}.getAttribute('aria-expanded') === 'false'`])).result === true
  ) {
    const { result: id } = await command(["eval", `${card}.closest('article').id`]);
    assert.ok(typeof id === "string" && id);
    const selector = `article[id=${JSON.stringify(id)}] [data-unit-collapse]`;
    await command(["scrollintoview", selector]);
    await command(["click", selector]);
  }
  await command(["wait", "--fn", `${card}.getAttribute('aria-expanded') === 'true'`]);
}
