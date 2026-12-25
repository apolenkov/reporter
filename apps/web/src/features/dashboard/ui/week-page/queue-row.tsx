"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, type RefObject, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import type { LeadInfo } from "../../model/dashboard";
import { LeadAttentionNotes, LeadSignalMark } from "../dashboard-parts/lead-attention-badges";
import { LeadIdentity } from "../dashboard-parts/lead-row-parts";
import { LeadPrimaryAction } from "../dashboard-source-slot/lead-queue-actions";
import { LeadQueueDetail } from "../dashboard-source-slot/lead-queue-detail";
import {
  contentSummary,
  freshnessLabel,
  QUEUE_ROW_CELL_CLASS,
  QUEUE_ROW_GRID_CLASS,
} from "../dashboard-source-slot/lead-row-format";

interface QueueRowProps {
  readonly lead: LeadInfo;
  readonly reportId: string;
  readonly onMutated: () => void;
  readonly now?: Date | undefined;
}

interface RowToggleProps {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly leadName: string;
  readonly detailId: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

function RowToggle({ buttonRef, detailId, expanded, leadName, onToggle }: RowToggleProps) {
  const t = useTranslations("headDashboard");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="bare"
      aria-expanded={expanded}
      aria-controls={detailId}
      aria-label={t(expanded ? "queue.lessFor" : "queue.detailsFor", { name: leadName })}
      onClick={onToggle}
      className={`inline-flex size-[var(--touch-target-min)] shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] @max-[60rem]:order-1 ${QUEUE_ROW_CELL_CLASS.toggle}`}
    >
      <ChevronDown
        aria-hidden="true"
        className={`size-5 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
      />
    </Button>
  );
}

function RowFreshness({ lead, now }: Pick<QueueRowProps, "lead" | "now">) {
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  return (
    <span
      className={`text-compact text-[var(--color-muted-foreground)] @max-[60rem]:order-2 @max-[60rem]:basis-full ${QUEUE_ROW_CELL_CLASS.freshness}`}
    >
      {freshnessLabel(lead, { timeZone, locale, now })}
    </span>
  );
}

/** One line of its own when narrow, two grid cells when wide. */
function RowStatus({ lead }: { readonly lead: LeadInfo }) {
  return (
    <span
      className={`flex min-w-0 flex-wrap items-center gap-x-3 @max-[60rem]:order-3 @max-[60rem]:basis-full @[60rem]:contents ${QUEUE_ROW_CELL_CLASS.status}`}
    >
      <span className="flex min-w-0 items-center">
        <LeadSignalMark signal={lead.signal} />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3.5 text-compact">
        <LeadAttentionNotes lead={lead} />
      </span>
    </span>
  );
}

function RowSummary({
  lead,
  reportId,
  onMutated,
  now,
  children,
}: QueueRowProps & { readonly children: JSX.Element }) {
  const locale = useAppLocale();
  return (
    <div className={QUEUE_ROW_GRID_CLASS}>
      <LeadIdentity lead={lead} />
      <RowFreshness lead={lead} now={now} />
      <RowStatus lead={lead} />
      <span
        className={`text-compact text-[var(--color-muted-foreground)] @max-[60rem]:order-5 ${QUEUE_ROW_CELL_CLASS.records}`}
      >
        {contentSummary(lead, locale)}
      </span>
      <span
        className={`flex min-h-[var(--touch-target-min)] items-center @max-[60rem]:order-6 @max-[60rem]:ml-auto ${QUEUE_ROW_CELL_CLASS.action}`}
      >
        <LeadPrimaryAction lead={lead} reportId={reportId} onMutated={onMutated} />
      </span>
      {children}
    </div>
  );
}

function useRowState(onMutated: () => void) {
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const restoreRowFocus = () => {
    onMutated();
    window.requestAnimationFrame(() => toggleRef.current?.focus());
  };
  const toggleExpanded = () => {
    setExpanded((current) => !current);
  };
  return { expanded, toggleExpanded, toggleRef, restoreRowFocus };
}

export function QueueRow({ lead, reportId, onMutated, now }: QueueRowProps): JSX.Element {
  const { expanded, toggleExpanded, toggleRef, restoreRowFocus } = useRowState(onMutated);
  const detailId = `lead-queue-detail-${lead.id}`;
  return (
    <li
      data-testid="lead-queue-row"
      data-priority={lead.priority}
      className="min-w-0 border-t border-[var(--color-border-subtle)]"
    >
      <RowSummary lead={lead} reportId={reportId} onMutated={restoreRowFocus} now={now}>
        <RowToggle
          buttonRef={toggleRef}
          detailId={detailId}
          expanded={expanded}
          leadName={lead.name}
          onToggle={toggleExpanded}
        />
      </RowSummary>
      {expanded ? (
        <LeadQueueDetail
          lead={lead}
          reportId={reportId}
          detailId={detailId}
          onMutated={restoreRowFocus}
          now={now}
        />
      ) : null}
    </li>
  );
}
