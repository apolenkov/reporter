import { command } from "./browser.js";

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

/** Opens the Review tab of the week page. */
export async function openReviewStep(session?: string): Promise<void> {
  // The week header stays on top while the steps scroll away under it.
  await command(["scrollintoview", REVIEW_STEP], session);
  await command(["click", REVIEW_STEP], session);
}
