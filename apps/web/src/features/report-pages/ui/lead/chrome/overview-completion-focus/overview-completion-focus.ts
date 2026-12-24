import { flushSync } from "react-dom";

import { revealAndFocus } from "../../../../../../shared/ui/feedback/reveal-and-focus";
import type { LeadSubmitReadiness } from "../../../../../report-sections";

function findOverviewTarget(focus: string): HTMLElement | undefined {
  return (
    document.getElementById(focus) ??
    Array.from(document.querySelectorAll<HTMLElement>("[data-overview-focus]")).find(
      (element) => element.dataset.overviewFocus === focus,
    )
  );
}

function focusWeekTab(article: Element | null | undefined, week: string): void {
  const table = article?.closest<HTMLElement>(".overview-table");
  if (table?.dataset.narrow !== "true") return;
  table
    .querySelector<HTMLButtonElement>(
      `[data-overview-week-tab="${CSS.escape(week)}"][aria-selected="false"]`,
    )
    ?.focus();
}

function openInertPanel(target: HTMLElement): void {
  const panel = target.closest("[inert]")?.closest('[role="region"]');
  if (!panel) return;
  const toggle = document.querySelector<HTMLButtonElement>(
    `button[aria-controls="${CSS.escape(panel.id)}"][aria-expanded="false"]`,
  );
  if (toggle)
    flushSync(() => {
      toggle.click();
    });
}

function openCompletionField(target: HTMLElement, field: string): void {
  openInertPanel(target);
  target.focus();
  flushSync(() => {
    target.click();
  });
  document
    .querySelector<HTMLTextAreaElement>(`[role="dialog"] textarea[id$="${CSS.escape(field)}"]`)
    ?.focus();
}

function revealOverviewRow(target: HTMLElement): void {
  const article = target.closest("article");
  const lane = target.closest<HTMLElement>(
    "[data-overview-lineage-lane],[data-overview-create-lane]",
  );
  const week = lane?.dataset.overviewLineageLane ?? lane?.dataset.overviewCreateLane;
  if (week) focusWeekTab(article, week);
  if (article === target)
    article
      .querySelector<HTMLButtonElement>('[data-unit-collapse][aria-expanded="false"]')
      ?.click();
  revealAndFocus(target, { scope: article });
}

export function focusCompletionIssue(focus?: string): void {
  const target = focus
    ? findOverviewTarget(focus)
    : document.querySelector<HTMLElement>('[data-overview-focus^="confirm:current:"]');
  if (!target) return;
  const field = target.dataset.completionField;
  if (field) openCompletionField(target, field);
  else revealOverviewRow(target);
}

export function firstPendingReviewFocus(readiness: LeadSubmitReadiness): string | undefined {
  return readiness.blockingIssues.find((issue) =>
    issue.id.startsWith("submit-validation:UNCONFIRMED_CARRIED_ITEM:"),
  )?.overviewFocus;
}
