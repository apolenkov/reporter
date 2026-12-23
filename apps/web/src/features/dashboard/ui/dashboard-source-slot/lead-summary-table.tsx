"use client";

import type { DbRole } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { ChevronDown } from "lucide-react";
import type { RefObject } from "react";
import { type JSX, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
import { LeadAttentionBadges } from "../dashboard-parts/lead-attention-badges";
import { LeadCountBadge, QueueFilterNotice } from "../dashboard-parts/queue-heading-chrome";
import { LeadPrimaryAction } from "./lead-queue-actions";
import { LeadQueueDetail } from "./lead-queue-detail";
import {
  contentSummary,
  freshnessLabel,
  leadStatusLabel,
  QUEUE_ACTION_CELL_CLASS,
  QUEUE_ACTIONS_CLASS,
  QUEUE_META_CLASS,
  QUEUE_ROW_GRID_CLASS,
  STATUS_CLASSES,
} from "./lead-row-format";

const ROLE_KEY = {
  lead: "roles.lead",
  head: "roles.head",
  admin: "roles.admin",
  viewer: "roles.viewer",
} as const satisfies Record<DbRole, string>;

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
}

function LeadIdentity({ lead }: { readonly lead: LeadInfo }) {
  const tc = useTranslations("common");
  return (
    <div className="flex min-w-0 flex-1 basis-36 items-center gap-3">
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-muted)] text-xs font-bold text-[var(--color-primary)]">
        {lead.initials}
      </span>
      <span className="min-w-0">
        <span className="block break-words font-semibold text-[var(--color-foreground)]">
          {lead.name}
        </span>
        {lead.role === "lead" ? null : (
          <span className="block truncate text-xs text-[var(--color-muted-foreground)]">
            {tc(ROLE_KEY[lead.role])}
          </span>
        )}
      </span>
    </div>
  );
}

function LeadMarkedProductsNote({ count }: { readonly count: number }) {
  const tc = useTranslations("common");
  if (count === 0) return null;
  return (
    <span
      data-attention="marked-products"
      className="mt-0.5 block break-words text-xs font-medium text-[var(--color-foreground)]"
    >
      {tc("statuses.markedCount", { count })}
    </span>
  );
}

function LeadStateBadges({ lead }: { readonly lead: LeadInfo }) {
  const locale = useAppLocale();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-sm:justify-start max-lg:justify-end">
      <Badge tone="plain" className={`whitespace-nowrap border ${STATUS_CLASSES[lead.status]}`}>
        {leadStatusLabel(lead.status, locale)}
      </Badge>
      {lead.status === "submitted" || lead.reviewState === "changes-requested" ? (
        <Badge
          tone="plain"
          className="whitespace-nowrap border border-[var(--color-border)] bg-[var(--color-surface-muted)] font-medium text-[var(--color-foreground)]"
        >
          {lead.reviewLabel}
        </Badge>
      ) : null}
      <LeadAttentionBadges lead={lead} />
    </div>
  );
}

function LeadRowToggle({
  buttonRef,
  detailId,
  expanded,
  leadName,
  onToggle,
}: {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly leadName: string;
  readonly detailId: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("headDashboard");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      aria-expanded={expanded}
      aria-controls={detailId}
      aria-label={
        expanded
          ? t("queue.lessFor", { name: leadName })
          : t("queue.detailsFor", { name: leadName })
      }
      onClick={onToggle}
      className="h-[var(--dashboard-action-h)] w-fit max-w-full shrink-0 whitespace-nowrap"
    >
      {expanded ? t("queue.less") : t("queue.details")}
      <ChevronDown
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
      />
    </Button>
  );
}

function LeadQueueRowSummary({
  lead,
  reportId,
  onMutated,
  toggleRef,
  detailId,
  expanded,
  onToggle,
}: {
  readonly lead: LeadInfo;
  readonly reportId: string;
  readonly onMutated: () => void;
  readonly toggleRef: RefObject<HTMLButtonElement | null>;
  readonly detailId: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const freshness = freshnessLabel(lead, locale);
  return (
    <div className={QUEUE_ROW_GRID_CLASS}>
      <LeadIdentity lead={lead} />
      <LeadStateBadges lead={lead} />
      <div className={QUEUE_META_CLASS}>
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="min-w-0 text-compact text-[var(--color-muted-foreground)]">
            {freshness}
          </span>
          {lead.isStale ? (
            <span className="min-w-0 text-compact font-medium text-[var(--color-destructive)]">
              {t("queue.needsAttention")}
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-col items-start text-compact font-medium text-[var(--color-foreground)]">
          <span>{contentSummary(lead, locale)}</span>
          <LeadMarkedProductsNote count={lead.markedProducts.length} />
        </span>
      </div>
      <div className={QUEUE_ACTIONS_CLASS}>
        <div
          className={`flex flex-wrap items-center sm:justify-end [&>a]:h-[var(--dashboard-action-h)] [&>a]:w-full [&>a]:justify-center [&>button]:h-[var(--dashboard-action-h)] [&>button]:w-full [&>button]:justify-center ${QUEUE_ACTION_CELL_CLASS}`}
        >
          <LeadPrimaryAction lead={lead} reportId={reportId} onMutated={onMutated} />
        </div>
        <LeadRowToggle
          buttonRef={toggleRef}
          detailId={detailId}
          expanded={expanded}
          leadName={lead.name}
          onToggle={onToggle}
        />
      </div>
    </div>
  );
}

function LeadQueueRow({
  lead,
  reportId,
  onMutated,
}: {
  readonly lead: LeadInfo;
  readonly reportId: string;
  readonly onMutated: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const detailId = `lead-queue-detail-${lead.id}`;
  const restoreRowFocus = () => {
    onMutated();
    window.requestAnimationFrame(() => toggleRef.current?.focus());
  };

  return (
    <li
      data-testid="lead-queue-row"
      data-priority={lead.priority}
      className={`min-w-0 overflow-hidden rounded-[var(--radius)] border bg-[var(--color-background)] ${
        lead.isStale ? "border-[var(--color-warning)]" : "border-[var(--color-border)]"
      }`}
    >
      <LeadQueueRowSummary
        lead={lead}
        reportId={reportId}
        onMutated={restoreRowFocus}
        toggleRef={toggleRef}
        detailId={detailId}
        expanded={expanded}
        onToggle={() => setExpanded((current) => !current)}
      />

      {expanded ? (
        <LeadQueueDetail
          lead={lead}
          reportId={reportId}
          detailId={detailId}
          onMutated={restoreRowFocus}
        />
      ) : null}
    </li>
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
    <section className="card-surface min-w-0" aria-labelledby="lead-summary-heading">
      <header className="border-b border-[var(--color-border)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            ref={headingRef}
            id="lead-summary-heading"
            tabIndex={-1}
            className="scroll-mt-4 text-base font-semibold text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {t("queue.title")}
          </h2>
          <LeadCountBadge
            groupTotal={leads.length}
            orgTotal={expectedLeads}
            showGroupScope={showGroupScope}
          />
        </div>
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {t("queue.subtitle")}
        </p>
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
        <EmptyState title={emptyMessage} className="m-3 sm:m-4" />
      ) : (
        <ul className="grid min-w-0 gap-2 p-3 sm:p-4">
          {visibleLeads.map((lead) => (
            <LeadQueueRow key={lead.id} lead={lead} reportId={reportId} onMutated={onMutated} />
          ))}
        </ul>
      )}
    </section>
  );
}
