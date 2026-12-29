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
