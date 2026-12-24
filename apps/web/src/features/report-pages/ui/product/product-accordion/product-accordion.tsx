"use client";

import { type JSX, useRef, useState } from "react";

import { reportHasContent, type WeeklyProductReport } from "../../../../report-sections";
import type { AccordionReviewContext } from "../../../../review";
import { AccordionHeader } from "../accordion-header";
import { AccordionSections } from "../accordion-sections";
import {
  type AccordionToggle,
  resolveExpanded,
  shouldShowNeedsAttention,
  useScrollIntoViewOnHighlight,
} from "../product-accordion-state";

interface ProductAccordionProps {
  readonly report: WeeklyProductReport;
  readonly defaultOpen?: boolean | undefined;
  readonly highlighted?: boolean | undefined;
  readonly scrollIntoViewOnHighlight?: boolean | undefined;
  readonly navigationEpoch?: number | undefined;
  readonly instanceRootId?: string | undefined;
  readonly review?: AccordionReviewContext | undefined;
}

// Empty cards use a quiet tint; an active highlight gets the accent ring.
// This helper keeps the render body focused on state wiring.
function surfaceProps(hasContent: boolean, isHighlightActive: boolean) {
  return {
    className: `card-surface-elevated scroll-mt-28 overflow-hidden rounded-[var(--radius)] border transition-[border-color,box-shadow] motion-reduce:transition-none ${
      hasContent ? "card-surface-fill" : "bg-[var(--color-surface-empty-tint)]"
    }`,
    style: {
      borderColor: isHighlightActive ? "var(--color-brand-accent)" : "var(--card-surface-border)",
      boxShadow: isHighlightActive
        ? "0 0 0 2px var(--color-highlight-shadow), 0 8px 18px -14px var(--color-border-strong)"
        : undefined,
    },
  };
}

interface ExpandingSectionsProps {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
  readonly showNeedsAttention: boolean;
  readonly expanded: boolean;
  readonly panelId: string;
  readonly toggleId: string;
}

// Keep the collapsed panel mounted while height animates through a 0fr→1fr grid
// row; only visibility and interaction state change while hidden.
function ExpandingSections({ expanded, panelId, toggleId, ...sections }: ExpandingSectionsProps) {
  return (
    <div
      id={panelId}
      role="region"
      aria-labelledby={toggleId}
      data-print-expand="true"
      className={`grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none ${
        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div
        className="min-h-0 overflow-hidden"
        inert={expanded ? undefined : true}
        aria-hidden={!expanded}
      >
        <AccordionSections {...sections} />
      </div>
    </div>
  );
}

function useProductAccordion({
  report,
  defaultOpen = false,
  highlighted = false,
  scrollIntoViewOnHighlight = false,
  navigationEpoch,
  instanceRootId,
}: ProductAccordionProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [toggle, setToggle] = useState<AccordionToggle | null>(null);
  const hasContent = reportHasContent(report);
  const expanded = resolveExpanded(
    toggle,
    { navigationEpoch, highlighted },
    { hasContent, defaultOpen },
  );
  const onToggle = () => setToggle({ navigationEpoch, value: !expanded });
  const isHighlightActive = highlighted && hasContent;
  const rootId = instanceRootId ?? `report-product-${report.id}`;

  useScrollIntoViewOnHighlight(rootRef, isHighlightActive, {
    enabled: scrollIntoViewOnHighlight,
    navigationEpoch,
  });

  return { rootRef, rootId, hasContent, expanded, onToggle, isHighlightActive };
}

interface AccordionViewState {
  readonly rootId: string;
  readonly hasContent: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

interface ProductAccordionContentProps {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
  readonly state: AccordionViewState;
}

function ProductAccordionContent({ report, review, state }: ProductAccordionContentProps) {
  const { rootId, hasContent, expanded, onToggle } = state;
  const toggleId = `${rootId}-toggle`;
  const panelId = `${rootId}-panel`;
  return (
    <>
      <h3 className="m-0 text-base font-normal">
        <AccordionHeader
          report={report}
          hasContent={hasContent}
          expanded={expanded}
          onToggle={onToggle}
          toggleId={toggleId}
          panelId={panelId}
        />
      </h3>

      {hasContent ? (
        <ExpandingSections
          report={report}
          review={review}
          showNeedsAttention={shouldShowNeedsAttention(report)}
          expanded={expanded}
          panelId={panelId}
          toggleId={toggleId}
        />
      ) : null}
    </>
  );
}

export function ProductAccordion(props: ProductAccordionProps): JSX.Element {
  const state = useProductAccordion(props);
  const { rootRef, rootId, hasContent, isHighlightActive } = state;

  return (
    <div
      ref={rootRef}
      id={rootId}
      data-feedback-anchor={rootId}
      data-print-empty={hasContent ? undefined : "true"}
      {...surfaceProps(hasContent, isHighlightActive)}
    >
      <ProductAccordionContent report={props.report} review={props.review} state={state} />
    </div>
  );
}
