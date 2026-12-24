"use client";

import { type JSX, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import type { WeeklyProductReport } from "../../../report-sections";
import type { AccordionReviewContext } from "../../../review";
import { AccordionHeader } from "../product/accordion-header";
import { AccordionSections } from "../product/accordion-sections";
import {
  type AccordionToggle,
  resolveExpanded,
  shouldShowNeedsAttention,
  useScrollIntoViewOnHighlight,
} from "../product/product-accordion-state";
import { leadNames } from "../report-summary/product-summary";
import type { ProductListRow } from "./product-list-model";

const LINE_CLASS = "scroll-mt-28 border-t border-[var(--color-border-subtle)]";

interface OpenableRowProps {
  readonly row: ProductListRow;
  readonly defaultOpen: boolean;
  readonly highlighted: boolean;
  readonly scrollIntoView: boolean;
  readonly navigationEpoch: number;
  /** Set where one product stands under several leads. */
  readonly rootId?: string | undefined;
  readonly cardLead?: string | undefined;
  readonly review: AccordionReviewContext | undefined;
}

// The panel stays mounted while its height animates through a 0fr→1fr grid row.
function RowPanel({
  report,
  review,
  expanded,
  panelId,
  toggleId,
}: {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
  readonly expanded: boolean;
  readonly panelId: string;
  readonly toggleId: string;
}) {
  const t = useTranslations("headReports");
  const leads = leadNames(report.leads);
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
        {leads.length > 2 ? (
          <p className="pt-2 text-compact text-[var(--color-muted-foreground)]">
            {t("page.leadsAll", { names: leads.join(", ") })}
          </p>
        ) : null}
        {report.unbackedMark ? (
          <div className="pt-3">
            <UnbackedMarkNote mark={report.unbackedMark} />
          </div>
        ) : null}
        <AccordionSections
          report={report}
          review={review}
          showNeedsAttention={shouldShowNeedsAttention(report)}
        />
      </div>
    </div>
  );
}

function OpenableRow({
  row,
  defaultOpen,
  highlighted,
  scrollIntoView,
  navigationEpoch,
  review,
  ...props
}: OpenableRowProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [toggle, setToggle] = useState<AccordionToggle | null>(null);
  const expanded = resolveExpanded(
    toggle,
    { navigationEpoch, highlighted },
    { hasContent: true, defaultOpen },
  );
  const rootId = props.rootId ?? `report-product-${row.id}`;
  const toggleId = `${rootId}-toggle`;
  const panelId = `${rootId}-panel`;
  useScrollIntoViewOnHighlight(rootRef, highlighted, {
    enabled: scrollIntoView,
    navigationEpoch,
  });
  return (
    <div
      ref={rootRef}
      id={rootId}
      data-feedback-anchor={rootId}
      className={`${LINE_CLASS} ${highlighted ? "ring-2 ring-[var(--color-brand-accent)]" : ""}`}
    >
      <h3 className="m-0 text-base font-normal">
        <AccordionHeader
          report={row.headline}
          draftNote={row.draftNote}
          noteOnly={row.noteOnly}
          cardLead={props.cardLead}
          expanded={expanded}
          onToggle={() => setToggle({ navigationEpoch, value: !expanded })}
          toggleId={toggleId}
          panelId={panelId}
        />
      </h3>
      <RowPanel
        report={row.report}
        review={review}
        expanded={expanded}
        panelId={panelId}
        toggleId={toggleId}
      />
    </div>
  );
}

// A product the submitted-only view holds no section of: the row says what the
// draft says and opens it the way a jump does.
function DraftRow({
  row,
  onOpen,
}: {
  readonly row: ProductListRow;
  readonly onOpen: (productId: string) => void;
}) {
  const id = `report-product-${row.id}`;
  return (
    <div id={id} tabIndex={-1} className={LINE_CLASS}>
      <h3 className="m-0 text-base font-normal">
        <AccordionHeader
          report={row.headline}
          draftNote={row.draftNote}
          noteOnly={row.noteOnly}
          expanded={false}
          onToggle={() => onOpen(row.id)}
          toggleId={`${id}-toggle`}
          panelId={undefined}
        />
      </h3>
    </div>
  );
}

/** One product of the list: its closed line and, on request, its section. */
export function ProductRow({
  onOpenDraft,
  ...props
}: OpenableRowProps & { readonly onOpenDraft: (productId: string) => void }): JSX.Element {
  return props.row.draftOnly ? (
    <DraftRow row={props.row} onOpen={onOpenDraft} />
  ) : (
    <OpenableRow {...props} />
  );
}
