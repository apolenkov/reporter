"use client";

import { ClockAlert, OctagonX, Undo2 } from "lucide-react";
import { type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { LeadInfo, LeadSignal } from "../../model/dashboard";
import { leadStatusLabel, signalLabel } from "../dashboard-source-slot/lead-row-format";

const SIGNAL_DOT_CLASS: Readonly<Record<Exclude<LeadSignal, "blocked">, string>> = {
  "at-risk": "bg-[var(--color-status-dot-at-risk)]",
  "on-track": "bg-[var(--color-brand-accent)]",
  "no-signal": "bg-[var(--color-muted-foreground)]",
};

const SIGNAL_LINE_CLASS = "inline-flex items-center gap-1.5 text-sm";
const ALARM_CLASS = "font-semibold text-[var(--color-destructive-emphasis)]";

/** The lead's worst product status: a dot and a word, a blocker with its own mark. */
export function LeadSignalMark({ signal }: { readonly signal: LeadSignal }): JSX.Element {
  const locale = useAppLocale();
  return (
    <span
      data-signal={signal}
      className={`${SIGNAL_LINE_CLASS} ${signal === "blocked" ? ALARM_CLASS : "text-[var(--color-foreground)]"}`}
    >
      {signal === "blocked" ? (
        <OctagonX aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <span
          aria-hidden="true"
          className={`mx-1 size-2 shrink-0 rounded-full ${SIGNAL_DOT_CLASS[signal]}`}
        />
      )}
      {signalLabel(signal, locale)}
    </span>
  );
}

// Sent and approved are said by the group heading; only the rest is repeated here.
function stateNote(lead: LeadInfo): string | null {
  if (lead.reviewState === "changes-requested") return lead.reviewLabel;
  if (lead.status === "submitted" && lead.reviewState === "awaiting") return lead.reviewLabel;
  return null;
}

function LeadStateNotes({ lead }: { readonly lead: LeadInfo }) {
  const locale = useAppLocale();
  const note = stateNote(lead);
  return (
    <>
      {lead.status === "pending" ? <span>{leadStatusLabel(lead.status, locale)}</span> : null}
      {note ? <span>{note}</span> : null}
    </>
  );
}

// Finding 13-O-2: missed versus late, with the day gradation — a fresh gap
// and a week of silence must not read the same, and a late submission is a
// different fact than a missing one.
function DeadlineLatenessNote({ lead }: { readonly lead: LeadInfo }) {
  const t = useTranslations("headDashboard");
  if (lead.missedDays !== null) {
    return (
      <span
        data-attention="deadline-passed"
        className={`inline-flex items-center gap-1.5 ${ALARM_CLASS}`}
      >
        <ClockAlert aria-hidden="true" className="size-4 shrink-0" />
        {t("queue.attentionMissed", { days: lead.missedDays })}
      </span>
    );
  }
  if (lead.lateDays !== null) {
    return (
      <span
        data-attention="late-submission"
        className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-in-progress-fg)]"
      >
        <ClockAlert aria-hidden="true" className="size-4 shrink-0" />
        {t("queue.attentionLate", { days: lead.lateDays })}
      </span>
    );
  }
  return null;
}

export function LeadAttentionNotes({ lead }: { readonly lead: LeadInfo }): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <>
      <LeadStateNotes lead={lead} />
      {lead.requestsReopen ? (
        <span
          data-attention="reopen-request"
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-in-progress-fg)]"
        >
          <Undo2 aria-hidden="true" className="size-4 shrink-0" />
          {t("queue.attentionReopenRequest")}
        </span>
      ) : null}
      <DeadlineLatenessNote lead={lead} />
      {lead.isStale ? <span className={ALARM_CLASS}>{t("queue.needsAttention")}</span> : null}
      {lead.markedProducts.length > 0 ? (
        <span data-attention="marked-products" className="text-[var(--color-muted-foreground)]">
          {t("queue.row.marked", { count: lead.markedProducts.length })}
        </span>
      ) : null}
    </>
  );
}
