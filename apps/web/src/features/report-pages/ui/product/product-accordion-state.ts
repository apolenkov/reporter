import { type RefObject, useEffect } from "react";

import type { WeeklyProductReport } from "../../../report-sections";
import { SCROLL_INTO_VIEW_DELAY_MS } from "./accordion-tokens";

// Toggle is paired with the navigation that preceded it: manual collapse sticks
// through ordinary renders, while the next explicit jump force-opens the target.
export interface AccordionToggle {
  readonly navigationEpoch: number | undefined;
  readonly value: boolean;
}

interface ResolveExpandedOptions {
  readonly hasContent: boolean;
  readonly defaultOpen: boolean;
}

export function resolveExpanded(
  toggle: AccordionToggle | null,
  {
    navigationEpoch,
    highlighted,
  }: {
    readonly navigationEpoch: number | undefined;
    readonly highlighted: boolean;
  },
  { hasContent, defaultOpen }: ResolveExpandedOptions,
): boolean {
  if (toggle !== null && toggle.navigationEpoch === navigationEpoch) {
    return toggle.value;
  }
  const explicitlyNavigated = navigationEpoch !== undefined && navigationEpoch > 0;
  return ((highlighted || explicitlyNavigated) && hasContent) || defaultOpen;
}

// Skip escalation when its text already appears as a row (derived from blocked
// item/risk; would duplicate inside Risks & Blockers). Distinct summaries still show.
export function shouldShowNeedsAttention(report: WeeklyProductReport): boolean {
  const attention = report.needsAttention;
  if (typeof attention !== "string" || attention.length === 0) {
    return false;
  }
  const renderedTexts = new Set([
    ...report.currentWeek.map((item) => item.text),
    ...report.nextWeek.map((item) => item.text),
    ...report.risks.map((risk) => risk.problem),
  ]);
  return !renderedTexts.has(attention);
}

interface UseScrollIntoViewOnHighlightOptions {
  readonly enabled: boolean;
  readonly navigationEpoch: number | undefined;
}

export function useScrollIntoViewOnHighlight(
  rootRef: RefObject<HTMLElement | null>,
  highlighted: boolean,
  { enabled, navigationEpoch }: UseScrollIntoViewOnHighlightOptions,
): void {
  useEffect(() => {
    if (!highlighted || !enabled) return;
    const handle = window.setTimeout(() => {
      // An explicit risk link takes precedence over the author's first product.
      if (!navigationEpoch && document.activeElement?.id.startsWith("report-risk-")) return;
      const prefersReducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior = prefersReducedMotion ? "auto" : "smooth";
      rootRef.current?.scrollIntoView({ behavior, block: "start" });
    }, SCROLL_INTO_VIEW_DELAY_MS);
    return () => {
      window.clearTimeout(handle);
    };
  }, [highlighted, enabled, navigationEpoch, rootRef]);
}
