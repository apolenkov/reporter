"use client";

import { type JSX, useContext, useEffect, useRef, useState } from "react";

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
import { ReaderReport } from "../weekly/weekly-report-actions/reader-memory";
import { readPosition, rememberPosition } from "../weekly/weekly-report-actions/reader-storage";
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

function RowPanelBody({
  report,
  review,
}: {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
}) {
  const t = useTranslations("headReports");
  const leads = leadNames(report.leads);
  return (
    <>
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
    </>
  );
}

interface RowPanelProps {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
  readonly expanded: boolean;
  readonly panelId: string;
  readonly toggleId: string;
}

// The panel stays mounted while its height animates through a 0fr→1fr grid row.
function RowPanel({ report, review, expanded, panelId, toggleId }: RowPanelProps) {
  return (
    <div
      id={panelId}
      role="region"
      aria-labelledby={toggleId}
      data-print-expand="true"
      className={`grid transition-[grid-template-rows] duration-300 data-[risk-jump=instant]:transition-none motion-reduce:transition-none ${
        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div
        className="min-h-0 overflow-hidden"
        inert={expanded ? undefined : true}
        aria-hidden={!expanded}
      >
        <RowPanelBody report={report} review={review} />
      </div>
    </div>
  );
}

function useSavedToggle({ rootId, row, highlighted, navigationEpoch }: OpenableRowProps) {
  const report = useContext(ReaderReport);
  const key = report === null ? null : `${report}:product:${encodeURIComponent(rootId ?? row.id)}`;
  const [toggle, setToggle] = useState<AccordionToggle | null>(() => {
    const value = readPosition(key);
    if (highlighted || (value !== "1" && value !== "0")) return null;
    return { navigationEpoch: 0, value: value === "1" };
  });
  useEffect(() => {
    if (toggle?.navigationEpoch !== navigationEpoch && (navigationEpoch > 0 || highlighted))
      rememberPosition(key, "1");
  }, [key, navigationEpoch, highlighted, toggle]);
  return { key, toggle, setToggle };
}

// Open state of one row; a new jump to the product overrides the reader's last toggle.
function useRowDisclosure(props: OpenableRowProps) {
  const { defaultOpen, highlighted, scrollIntoView, navigationEpoch } = props;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { key, toggle, setToggle } = useSavedToggle(props);
  const expanded = resolveExpanded(
    toggle,
    { navigationEpoch, highlighted },
    { hasContent: true, defaultOpen },
  );
  useScrollIntoViewOnHighlight(rootRef, highlighted, {
    enabled: scrollIntoView,
    navigationEpoch,
  });
  const onToggle = () => {
    rememberPosition(key, expanded ? "0" : "1");
    setToggle({ navigationEpoch, value: !expanded });
  };
  return { rootRef, expanded, onToggle };
}

function RowHeading({
  row,
  cardLead,
  expanded,
  onToggle,
  toggleId,
  panelId,
}: {
  readonly row: ProductListRow;
  readonly cardLead: string | undefined;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly toggleId: string;
  readonly panelId: string;
}) {
  return (
    <h3 className="m-0 text-base font-normal">
      <AccordionHeader
        report={row.headline}
        draftNote={row.draftNote}
        noteOnly={row.noteOnly}
        cardLead={cardLead}
        expanded={expanded}
        onToggle={onToggle}
        toggleId={toggleId}
        panelId={panelId}
      />
    </h3>
  );
}

function rowPartIds(rootId: string) {
  return { toggleId: `${rootId}-toggle`, panelId: `${rootId}-panel` };
}

function OpenableRow(props: OpenableRowProps) {
  const { row, review, highlighted } = props;
  const { rootRef, expanded, onToggle } = useRowDisclosure(props);
  const rootId = props.rootId ?? `report-product-${row.id}`;
  const { toggleId, panelId } = rowPartIds(rootId);
  return (
    <div
      ref={rootRef}
      id={rootId}
      data-feedback-anchor={rootId}
      className={`${LINE_CLASS} ${highlighted ? "ring-2 ring-[var(--color-brand-accent)]" : ""}`}
    >
      <RowHeading
        row={row}
        cardLead={props.cardLead}
        expanded={expanded}
        onToggle={onToggle}
        toggleId={toggleId}
        panelId={panelId}
      />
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
          onToggle={() => {
            onOpen(row.id);
          }}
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
