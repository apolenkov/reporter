import { flushSync } from "react-dom";

import { revealAndFocus } from "../../../../../../shared/ui/feedback/reveal-and-focus";
import type { LeadSubmitReadiness } from "../../../../../report-sections";

function findOverviewTarget(focus: string): HTMLElement | undefined {
  if (focus === "report-write" || focus === "report-actions") {
    const destination =
      focus === "report-write"
        ? document.querySelector<HTMLElement>('article[id^="product:"], article[id^="activity:"]')
        : document.querySelector<HTMLElement>(".lead-week-actions summary");
    const target =
      destination ??
      document.querySelector<HTMLElement>("[data-overview-focus-heading], [data-report-heading]");
    return target ?? undefined;
  }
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

function revealParent(panel: Element): void {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>("button[aria-controls]"),
  ).find((element) => element.getAttribute("aria-controls") === panel.id);
  if (button)
    flushSync(() => {
      button.click();
    });
}

function openRecordField(target: HTMLElement, name: string): void {
  const article = target.closest("article");
  if (!article) return;
  const panels = Array.from(article.querySelectorAll("[inert]"));
  for (const panel of panels) {
    if (panel.contains(target)) revealParent(panel);
  }
  flushSync(() => {
    target.click();
  });
  // The composer is portalled outside the card. Other forms may still be open.
  const scope =
    Array.from(document.querySelectorAll<HTMLElement>("[data-record-composer]")).find(
      (dialog) => dialog.dataset.recordComposer === target.dataset.overviewFocus,
    ) ?? article;
  const details = scope.querySelector<HTMLButtonElement>(
    'form button[aria-controls$="-details"][aria-expanded="false"]',
  );
  if (details)
    flushSync(() => {
      details.click();
    });
  const fields = scope.querySelectorAll<HTMLElement>("form [name]");
  const field = Array.from(fields).find((node) => node.getAttribute("name") === name);
  field?.focus();
}

function focusRecord(focus: string): boolean {
  const [key, name] = focus.split("/");
  if (!key?.startsWith("finish-")) return false;
  const target = Array.from(document.querySelectorAll<HTMLElement>("[data-record-field]")).find(
    (node) => node.dataset.overviewFocus === key,
  );
  if (!target?.dataset.recordField) return false;
  openRecordField(target, name ?? target.dataset.recordField);
  return true;
}

export function focusCompletionIssue(focus?: string): void {
  if (focusRecord(focus ?? "")) return;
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

// Scroll padding can move a fully visible item. Compare against the actual
// sticky header and phone bar before asking the browser to reveal anything.
function visibleBlocker(item: HTMLElement): boolean {
  const port = item.closest(".lead-completion-scrollport");
  const bounds = port?.getBoundingClientRect();
  const header = port?.querySelector(".lead-week-header");
  const bar = document.querySelector(".lead-week-actions");
  const top = header?.getBoundingClientRect().bottom ?? 0;
  const bottom =
    bar && getComputedStyle(bar).position === "fixed"
      ? bar.getBoundingClientRect().top
      : window.innerHeight;
  const rect = item.getBoundingClientRect();
  return (
    rect.height > 0 &&
    rect.top >= Math.max(0, top, bounds?.top ?? 0) &&
    rect.bottom <= Math.min(bottom, bounds?.bottom ?? window.innerHeight)
  );
}

export function focusBlockers(): void {
  const panel = document.getElementById("overview-readiness");
  const first = panel?.querySelector<HTMLElement>("[data-blocking-issues] > li");
  if (!first) {
    panel?.focus();
    return;
  }
  first.focus({ preventScroll: true });
  if (visibleBlocker(first)) return;
  first.scrollIntoView({ block: "nearest" });
  // A wrapped sticky header can be taller than the reserved scroll padding.
  const port = first.closest(".lead-completion-scrollport");
  const header = port?.querySelector(".lead-week-header");
  if (!header || getComputedStyle(header).position !== "sticky") return;
  const gap = first.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  if (gap < 0) port?.scrollBy({ top: Math.floor(gap) });
}
