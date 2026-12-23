"use client";

import type { DbRole } from "@weeklyreport/shared";
import { ChevronDown } from "lucide-react";
import type { RefObject } from "react";
import { type JSX, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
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

function LeadStateBadges({ lead }: { readonly lead: LeadInfo }) {
  const locale = useAppLocale();
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5 max-sm:flex-col max-sm:items-start max-lg:justify-end">
      <span
        className={`inline-flex rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASSES[lead.status]}`}
      >
        {leadStatusLabel(lead.status, locale)}
      </span>
      {lead.status === "submitted" || lead.reviewState === "changes-requested" ? (
        <span className="inline-flex rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-foreground)]">
          {lead.reviewLabel}
        </span>
      ) : null}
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
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={expanded}
      aria-controls={detailId}
      aria-label={
        expanded
          ? t("queue.lessFor", { name: leadName })
          : t("queue.detailsFor", { name: leadName })
      }
      onClick={onToggle}
      className={`inline-flex h-[var(--dashboard-action-h)] items-center justify-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border)] px-2 text-compact font-semibold text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)] ${QUEUE_ACTION_CELL_CLASS}`}
    >
      {expanded ? t("queue.less") : t("queue.details")}
      <ChevronDown
        aria-hidden="true"
        className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`}
      />
    </button>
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
        <span className="min-w-0 text-compact text-[var(--color-muted-foreground)] max-lg:after:ml-2 max-lg:after:content-['·']">
          {lead.isStale ? t("queue.freshnessWithAttention", { freshness }) : freshness}
        </span>
        <span className="min-w-0 text-compact font-medium text-[var(--color-foreground)]">
          {contentSummary(lead, locale)}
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

function LeadCountBadge({
  listed,
  expected,
}: {
  readonly listed: number;
  readonly expected: number | undefined;
}) {
  const t = useTranslations("headDashboard");
  const total = expected ?? listed;
  const outOfScope = total > listed;
  return (
    <span
      title={outOfScope ? t("queue.countScopeTitle", { listed, total }) : undefined}
      className="rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-0.5 text-compact font-semibold text-[var(--color-muted-foreground)]"
    >
      {outOfScope
        ? t("queue.countOfTotal", { listed, total })
        : t("queue.countReporters", { count: listed })}
    </span>
  );
}

export function LeadSummaryTable({
  leads,
  expectedLeads,
  reportId,
  onMutated,
}: LeadSummaryTableProps): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <section className="card-surface min-w-0" aria-labelledby="lead-summary-heading">
      <header className="border-b border-[var(--color-border)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id="lead-summary-heading"
            className="text-base font-semibold text-[var(--color-foreground)]"
          >
            {t("queue.title")}
          </h2>
          <LeadCountBadge listed={leads.length} expected={expectedLeads} />
        </div>
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {t("queue.subtitle")}
        </p>
      </header>

      {leads.length === 0 ? (
        <p className="p-5 text-sm text-[var(--color-muted-foreground)]">{t("queue.empty")}</p>
      ) : (
        <ul className="grid min-w-0 gap-2 p-3 sm:p-4">
          {leads.map((lead) => (
            <LeadQueueRow key={lead.id} lead={lead} reportId={reportId} onMutated={onMutated} />
          ))}
        </ul>
      )}
    </section>
  );
}
