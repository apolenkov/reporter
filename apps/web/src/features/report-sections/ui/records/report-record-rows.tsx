"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "../../model/weekly-report-groupers/weekly-report-types";

const OUTCOME_KEYS = {
  done: "au.o.d",
  continue: "au.o.c",
  plan_next: "au.rn",
  promote: "au.rp",
  restore: "au.o.rs",
  wont_do: "au.o.wd",
} as const;

function auditTimestamp(occurredAt: string): string {
  return occurredAt.replace("T", " ").replace(/:\d{2}(?:\.\d+)?Z$/, " UTC");
}

type OutcomeEvent = NonNullable<WeeklyReportItem["outcomeHistory"]>[number];

function OutcomeEventRow({ event }: { readonly event: OutcomeEvent }) {
  const t = useTranslations("leadOverview");
  return (
    <li className="[overflow-wrap:anywhere] hyphens-auto">
      {t("au.eb", {
        label: t(OUTCOME_KEYS[event.outcome]),
        actor: event.actorName,
        time: auditTimestamp(event.occurredAt),
      })}
      {event.reason ? t("au.rS", { reason: event.reason }) : ""}
    </li>
  );
}

function ItemOutcomeDetails({ item }: { readonly item: WeeklyReportItem }) {
  const t = useTranslations("leadOverview");
  const events = item.outcomeHistory ?? [];
  const resolution = item.resolution;
  if (events.length === 0 && resolution == null) return null;
  const resolutionListed =
    resolution != null && events.some((event) => event.id === resolution.eventId);
  return (
    <details className="mt-1.5 text-xs text-[var(--color-muted-foreground)]">
      <summary className="cursor-pointer font-medium text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
        {t("au.oh")}
      </summary>
      <ul className="mt-1 space-y-1">
        {events.map((event) => (
          <OutcomeEventRow key={event.id} event={event} />
        ))}
        {resolution != null && !resolutionListed ? (
          <li className="[overflow-wrap:anywhere] hyphens-auto">
            {t("au.rb", {
              actor: resolution.actorName,
              time: auditTimestamp(resolution.occurredAt),
            })}
          </li>
        ) : null}
      </ul>
    </details>
  );
}

export function ItemRecordContent({ item }: { readonly item: WeeklyReportItem }): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <div className="min-w-0 pt-px text-sm leading-normal text-[var(--color-foreground)]">
      <p className="[overflow-wrap:anywhere] hyphens-auto">{item.text}</p>
      {item.nextStepText ? (
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto">
          {t("au.nc", { text: item.nextStepText })}
        </p>
      ) : null}
      {item.resolution ? (
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto">
          {t("au.wr", { reason: item.resolution.reason })}
        </p>
      ) : null}
      <ItemOutcomeDetails item={item} />
    </div>
  );
}

export function RiskRecordContent({ risk }: { readonly risk: WeeklyReportRisk }): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <div className="min-w-0 pt-px">
      <div className="text-sm leading-snug text-[var(--color-foreground)]">{risk.problem}</div>
      {risk.impact || risk.mitigation ? (
        <div className="mt-1.5 grid grid-cols-1 items-baseline gap-x-2.5 gap-y-1 sm:grid-cols-[5.25rem_minmax(0,1fr)]">
          {risk.impact ? (
            <>
              <span className="text-compact font-bold text-[var(--color-destructive)]">
                {t("sh.i")}
              </span>
              <span className="text-compact leading-snug">{risk.impact}</span>
            </>
          ) : null}
          {risk.mitigation ? (
            <>
              <span className="text-compact font-bold text-[var(--color-muted-foreground)]">
                {t("sh.m")}
              </span>
              <span className="text-compact leading-snug text-[var(--color-brand-accent)]">
                {risk.mitigation}
              </span>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DecisionRecordContent({
  decision,
}: {
  readonly decision: WeeklyReportDecision;
}): JSX.Element {
  return (
    <span className="pt-px text-sm leading-normal text-[var(--color-foreground)]">
      {decision.text}
    </span>
  );
}
