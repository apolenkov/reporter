import type { CanonicalStatus } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { OctagonX } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { RowChevron } from "../../../../shared/ui/layout/folded-group";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import type { WeeklyProductReport } from "../../../report-sections";
import { leadNames, type ProductEssence, productEssence } from "../report-summary/product-summary";

/** Status, name, leads and arrow: the same columns in every list of the report. */
export const REPORT_ROW_GRID =
  "grid w-full grid-cols-[minmax(0,1fr)_var(--touch-target-min)] gap-x-2 md:grid-cols-[11rem_minmax(0,1fr)_14rem_var(--touch-target-min)] md:items-center md:gap-x-4";

const DOT_CLASS: Readonly<Record<Exclude<CanonicalStatus, "blocked">, string>> = {
  "at-risk": "bg-[var(--color-status-dot-at-risk)]",
  "on-track": "bg-[var(--color-brand-accent)]",
  empty: "bg-[var(--color-muted-foreground)]",
};

/** A dot and a word; only a blocker has its own mark and color. */
export function StatusMark({
  status,
  label,
}: {
  readonly status: CanonicalStatus;
  readonly label: string;
}): JSX.Element {
  return (
    <span
      data-part="status"
      data-status={status}
      className={`inline-flex min-w-0 items-center gap-1.5 text-compact ${
        status === "blocked"
          ? "font-semibold text-[var(--color-destructive-emphasis)]"
          : "text-[var(--color-foreground)]"
      }`}
    >
      {status === "blocked" ? (
        <OctagonX data-status-icon="true" aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <span
          data-status-icon="true"
          aria-hidden="true"
          className={`mx-1 size-2 shrink-0 rounded-full ${DOT_CLASS[status]}`}
        />
      )}
      {label}
    </span>
  );
}

const ESSENCE_CLASS = "text-[var(--color-foreground)]";

// The line quotes a record, so it steps aside once the record itself is in
// sight: in the open section and on paper. A missing reason is said nowhere else.
function EssenceLine({
  essence,
  expanded,
}: {
  readonly essence: ProductEssence | null;
  readonly expanded: boolean;
}): JSX.Element | null {
  const t = useTranslations("headReports");
  if (essence?.kind === "missingReason") {
    return (
      <span data-part="essence" className={ESSENCE_CLASS}>
        {t("reportSummary.missingReason")}
      </span>
    );
  }
  if (essence === null || expanded) return null;
  return (
    <span data-part="essence" data-print-hide="true" className={ESSENCE_CLASS}>
      {essence.kind === "text" ? essence.text : t("reportSummary.noOutcome")}
    </span>
  );
}

function SummaryLine({
  essence,
  expanded,
  draftNote,
}: {
  readonly essence: ProductEssence | null;
  readonly expanded: boolean;
  readonly draftNote: string | undefined;
}): JSX.Element {
  // Without a quote before it the note opens the line, so it takes no dot.
  const follows = essence !== null && (essence.kind === "missingReason" || !expanded);
  return (
    <span
      data-part="summary"
      className={`block min-w-0 text-compact [overflow-wrap:anywhere] ${
        draftNote === undefined ? "line-clamp-2" : ""
      }`}
    >
      <EssenceLine essence={essence} expanded={expanded} />
      {draftNote === undefined ? null : (
        <span data-part="note" className="text-xs text-[var(--color-muted-foreground)]">
          {follows ? `\u00A0· ${draftNote}` : draftNote}
        </span>
      )}
    </span>
  );
}

// Two names fit a row; a longer list is counted, and read out in full.
function Leads({ leads }: { readonly leads: string }): JSX.Element {
  const t = useTranslations("headReports");
  const names = leadNames(leads);
  if (names.length <= 2) return <>{names.join(", ")}</>;
  return (
    <>
      <span aria-hidden="true">
        {t("page.leadsMore", { names: names.slice(0, 2).join(", "), count: names.length - 2 })}
      </span>
      <span className="sr-only">{names.join(", ")}</span>
    </>
  );
}

interface HeaderIdentityProps {
  readonly cardLead: string | undefined;
  readonly noteOnly: boolean;
  readonly report: WeeklyProductReport;
  readonly expanded: boolean;
  readonly draftNote: string | undefined;
}

function HeaderIdentity(props: HeaderIdentityProps) {
  return (
    <>
      <span className="col-start-1 flex min-w-0 md:row-start-1">
        <StatusMark status={props.report.status} label={props.report.statusLabel} />
      </span>
      <span className="col-start-1 flex min-w-0 flex-col gap-0.5 md:col-start-2 md:row-start-1">
        <span data-part="title" className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">
          <WholeWords text={props.report.name} />
        </span>
        <SummaryLine
          essence={props.noteOnly ? null : productEssence(props.report)}
          expanded={props.expanded}
          draftNote={props.draftNote}
        />
      </span>
      <span
        data-part="leads"
        className="col-start-1 min-w-0 text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 md:text-right print:text-left"
      >
        {/* The card heading shows this lead; the button still has to name them. */}
        {props.cardLead === undefined ? null : <span className="sr-only">{props.cardLead} </span>}
        <Leads leads={props.report.leads} />
      </span>
    </>
  );
}

interface AccordionHeaderProps {
  /** The lead whose card holds the row and leaves the name out of its leads. */
  readonly cardLead?: string | undefined;
  readonly noteOnly?: boolean | undefined;
  readonly draftNote?: string | undefined;
  readonly report: WeeklyProductReport;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly toggleId: string;
  /** Absent for a row that has no section to control yet. */
  readonly panelId: string | undefined;
}

/** The closed line of a product: a button that opens its section. */
export function AccordionHeader(props: AccordionHeaderProps): JSX.Element {
  // Not pressable before the page script, but never dimmed: the row is the report's text.
  const hydrated = useHydratedClient();
  return (
    <Button
      disabled={!hydrated}
      variant="bare"
      type="button"
      id={props.toggleId}
      data-print-content="true"
      className={`${REPORT_ROW_GRID} cursor-pointer py-2.5 text-left disabled:opacity-100 transition-[background-color,border-color,box-shadow] hover:bg-[var(--color-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ring)] motion-reduce:transition-none max-md:min-h-[var(--touch-target-min)]`}
      onClick={props.onToggle}
      aria-expanded={props.expanded}
      aria-controls={props.panelId}
      data-product-accordion-toggle="true"
    >
      <HeaderIdentity
        report={props.report}
        expanded={props.expanded}
        draftNote={props.draftNote}
        noteOnly={props.noteOnly ?? false}
        cardLead={props.cardLead}
      />
      <span className="col-start-2 row-span-3 row-start-1 self-center md:col-start-4 md:row-span-1">
        <RowChevron expanded={props.expanded} />
      </span>
    </Button>
  );
}
