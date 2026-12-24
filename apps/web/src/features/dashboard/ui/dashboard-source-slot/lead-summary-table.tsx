"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { type JSX, type ReactNode, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
import { LeadCountBadge, QueueFilterNotice } from "../dashboard-parts/queue-heading-chrome";
import { queueGroups } from "../week-page/queue-groups";
import { QueueRow } from "../week-page/queue-row";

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

export function LeadSummaryTable({
  leads,
  expectedLeads,
  reportId,
  onMutated,
  awaitingOnly = false,
  clearFilterHref,
  showGroupScope = true,
  queueLoaded = true,
  now,
  menu,
  notice,
}: LeadSummaryTableProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const visibleLeads = awaitingOnly ? leads.filter((lead) => lead.status !== "submitted") : leads;
  const allSubmitted = awaitingOnly && queueLoaded && leads.length > 0;
  const emptyMessage = allSubmitted ? t("queue.emptyPending") : t("queue.empty");

  function focusHeading(): void {
    headingRef.current?.focus();
    window.requestAnimationFrame(() => headingRef.current?.focus());
  }

  return (
    <section
      className="@container min-w-0 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3.5 md:px-5"
      aria-labelledby="lead-summary-heading"
    >
      <header className="py-2">
        <div className="relative flex flex-wrap items-center gap-x-3">
          <h2
            ref={headingRef}
            id="lead-summary-heading"
            tabIndex={-1}
            className="flex min-h-[var(--touch-target-min)] min-w-0 scroll-mt-4 items-center text-lg font-semibold text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] max-sm:flex-1 max-sm:basis-0"
          >
            {t("queue.title")}
          </h2>
          <span className="max-sm:order-1 max-sm:basis-full">
            <LeadCountBadge
              groupTotal={leads.length}
              orgTotal={expectedLeads}
              showGroupScope={showGroupScope}
            />
          </span>
          <div className="ml-auto shrink-0">{menu}</div>
        </div>
        {awaitingOnly ? (
          <QueueFilterNotice
            listed={visibleLeads.length}
            total={leads.length}
            clearHref={clearFilterHref}
            onShowAll={focusHeading}
          />
        ) : null}
      </header>

      {visibleLeads.length === 0 ? (
        <EmptyState title={emptyMessage} className="mb-3" />
      ) : (
        <GroupedRows leads={visibleLeads} reportId={reportId} onMutated={onMutated} now={now} />
      )}
      {notice}
    </section>
  );
}
