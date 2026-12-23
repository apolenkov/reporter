"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import {
  CircleCheck,
  CircleHelp,
  ClockAlert,
  type LucideIcon,
  OctagonX,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { LeadInfo, LeadSignal } from "../../model/dashboard";
import { SIGNAL_BADGE_CLASSES, signalLabel } from "../dashboard-source-slot/lead-row-format";

const SIGNAL_ICONS: Readonly<Record<LeadSignal, LucideIcon>> = {
  blocked: OctagonX,
  "at-risk": TriangleAlert,
  "on-track": CircleCheck,
  "no-signal": CircleHelp,
};

const ATTENTION_BADGE_CLASS = "gap-1 whitespace-nowrap border px-2";
const REOPEN_BADGE_CLASS =
  "border-[var(--color-status-in-progress-fg)] bg-[var(--color-status-in-progress-bg)] text-[var(--color-status-in-progress-fg)]";
const DEADLINE_BADGE_CLASS =
  "border-[var(--color-chip-blocked-border)] bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive-emphasis)]";

export function LeadAttentionBadges({ lead }: { readonly lead: LeadInfo }): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const Icon = SIGNAL_ICONS[lead.signal];
  return (
    <>
      <Badge
        tone="plain"
        data-signal={lead.signal}
        className={`${ATTENTION_BADGE_CLASS} ${SIGNAL_BADGE_CLASSES[lead.signal]}`}
      >
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        {signalLabel(lead.signal, locale)}
      </Badge>
      {lead.requestsReopen ? (
        <Badge
          tone="plain"
          data-attention="reopen-request"
          className={`${ATTENTION_BADGE_CLASS} ${REOPEN_BADGE_CLASS}`}
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          {t("queue.attentionReopenRequest")}
        </Badge>
      ) : null}
      {lead.deadlinePassed ? (
        <Badge
          tone="plain"
          data-attention="deadline-passed"
          className={`${ATTENTION_BADGE_CLASS} ${DEADLINE_BADGE_CLASS}`}
        >
          <ClockAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          {t("queue.attentionDeadlinePassed")}
        </Badge>
      ) : null}
    </>
  );
}
