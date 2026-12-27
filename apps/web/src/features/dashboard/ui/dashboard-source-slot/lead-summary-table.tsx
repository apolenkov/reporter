"use client";

import { type JSX, type ReactNode, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
import { EmptyQueue } from "../dashboard-parts/lead-queue-empty";
import { LeadCountBadge, QueueFilterNotice } from "../dashboard-parts/queue-heading-chrome";
import { queueGroups } from "../week-page/queue-groups";
import { QueueRow } from "../week-page/queue-row";

const CARD_CLASS =
  "@container min-w-0 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3.5 md:px-5";

interface LeadSummaryTableProps {
  readonly leads: readonly LeadInfo[];
  // Leads the period expects; the queue lists only those that have a section.
  readonly expectedLeads?: number | undefined;
  readonly reportId: string;
  readonly onMutated: () => void;
  readonly awaitingOnly?: boolean | undefined;
  readonly clearFilterHref?: string | undefined;
  readonly showGroupScope?: boolean | undefined;
  readonly queueLoaded?: boolean | undefined;
  readonly now?: Date | undefined;
  // The queue's own "more" menu and the reminder line under the rows.
  readonly menu?: ReactNode;
  readonly notice?: ReactNode;
}

interface LeadSummaryHeadingProps {
  readonly title: string;
  readonly leadsCount: number;
  readonly expectedLeads: number | undefined;
  readonly showGroupScope: boolean;
  readonly menu: ReactNode;
}

interface LeadSummaryHeaderProps extends LeadSummaryHeadingProps {
  readonly onFilter: () => void;
  readonly awaitingOnly: boolean;
  readonly visibleCount: number;
  readonly queueLoaded: boolean;
  readonly clearFilterHref: string | undefined;
}

interface LeadSummaryResultsProps {
  readonly leads: readonly LeadInfo[];
  readonly allSubmitted: boolean;
  readonly filtered: boolean;
  readonly queueLoaded: boolean;
  readonly reportId: string;
  readonly onMutated: () => void;
  readonly now: Date | undefined;
}

// One list with headings between the rows: a row that changes its group keeps
// its open details and its focus.
function GroupedRows({
  leads,
  reportId,
  onMutated,
  now,
}: Pick<LeadSummaryTableProps, "leads" | "reportId" | "onMutated" | "now">) {
  const t = useTranslations("headDashboard");
  return (
    <ul className="min-w-0">
      {queueGroups(leads).flatMap((group) => [
        <li key={group.key} className="border-t border-[var(--color-border-subtle)] pt-2.5 pb-1.5">
          <h3 className="text-compact font-semibold text-[var(--color-muted-foreground)]">
            {t(`queue.groups.${group.key}`, { count: group.leads.length })}
          </h3>
        </li>,
        ...group.leads.map((lead) => (
          <QueueRow key={lead.id} lead={lead} reportId={reportId} onMutated={onMutated} now={now} />
        )),
      ])}
    </ul>
  );
}

function useLeadSummaryTable({
  leads,
  awaitingOnly = false,
}: Pick<LeadSummaryTableProps, "leads" | "awaitingOnly">) {
  const t = useTranslations("headDashboard");
  const visibleLeads = awaitingOnly ? leads.filter((lead) => lead.status !== "submitted") : leads;
  const allSubmitted = awaitingOnly && leads.length > 0;
  return { title: t("queue.title"), visibleLeads, allSubmitted };
}

function useQueueHeight(awaitingOnly: boolean) {
  const section = useRef<HTMLElement>(null);
  const [minHeight, setMinHeight] = useState(0);
  function preservePosition() {
    if (awaitingOnly || !section.current) return;
    if (window.scrollY <= 0) {
      setMinHeight(0);
      return;
    }
    // Removing rows can force the browser to scroll up at the end of the page.
    // Keep only the part of the queue needed to reach the current viewport bottom.
    const below = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
    setMinHeight(Math.max(0, section.current.offsetHeight - below));
  }
  return { ref: section, style: awaitingOnly ? { minHeight } : undefined, preservePosition };
}

function LeadSummaryHeading({
  title,
  leadsCount,
  expectedLeads,
  showGroupScope,
  menu,
}: LeadSummaryHeadingProps) {
  return (
    <div className="relative flex flex-wrap items-center gap-x-3">
      <h2
        id="lead-summary-heading"
        tabIndex={-1}
        className="flex min-h-[var(--touch-target-min)] min-w-0 scroll-mt-4 items-center text-lg font-semibold text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] max-sm:flex-1 max-sm:basis-0"
      >
        {title}
      </h2>
      <span className="max-sm:order-1 max-sm:basis-full">
        <LeadCountBadge
          groupTotal={leadsCount}
          orgTotal={expectedLeads}
          showGroupScope={showGroupScope}
        />
      </span>
      <div className="ml-auto shrink-0">{menu}</div>
    </div>
  );
}

function LeadSummaryHeader(props: LeadSummaryHeaderProps) {
  return (
    <header className="py-2">
      <LeadSummaryHeading
        title={props.title}
        leadsCount={props.leadsCount}
        expectedLeads={props.expectedLeads}
        showGroupScope={props.showGroupScope}
        menu={props.menu}
      />
      <QueueFilterNotice
        awaitingOnly={props.awaitingOnly}
        loaded={props.queueLoaded}
        listed={props.visibleCount}
        total={props.leadsCount}
        clearHref={props.clearFilterHref}
        onFilter={props.onFilter}
      />
    </header>
  );
}

function LeadSummaryResults(props: LeadSummaryResultsProps) {
  if (props.leads.length === 0) {
    return (
      <EmptyQueue
        allSubmitted={props.allSubmitted}
        filtered={props.filtered}
        queueLoaded={props.queueLoaded}
      />
    );
  }
  return (
    <GroupedRows
      leads={props.leads}
      reportId={props.reportId}
      onMutated={props.onMutated}
      now={props.now}
    />
  );
}

export function LeadSummaryTable(props: LeadSummaryTableProps): JSX.Element {
  const summary = useLeadSummaryTable(props);
  const { ref, style, preservePosition } = useQueueHeight(props.awaitingOnly ?? false);
  return (
    <section ref={ref} style={style} className={CARD_CLASS} aria-labelledby="lead-summary-heading">
      <LeadSummaryHeader
        onFilter={preservePosition}
        title={summary.title}
        leadsCount={props.leads.length}
        expectedLeads={props.expectedLeads}
        showGroupScope={props.showGroupScope ?? true}
        menu={props.menu}
        awaitingOnly={props.awaitingOnly ?? false}
        visibleCount={summary.visibleLeads.length}
        queueLoaded={props.queueLoaded ?? true}
        clearFilterHref={props.clearFilterHref}
      />
      <LeadSummaryResults
        leads={summary.visibleLeads}
        allSubmitted={summary.allSubmitted}
        filtered={props.awaitingOnly ?? false}
        queueLoaded={props.queueLoaded ?? true}
        reportId={props.reportId}
        onMutated={props.onMutated}
        now={props.now}
      />
      {props.notice}
    </section>
  );
}
