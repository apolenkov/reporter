"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { KpiData } from "../../model/dashboard";

interface KpiCardsProps {
  readonly data: KpiData;
}

const PERCENT_MAX = 100;

const KPI_CARD_CLASS =
  "flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 shadow-[var(--shadow-card-elevated)]";
const KPI_CAPTION_CLASS = "text-xs font-medium text-[var(--color-muted-foreground)]";

function SubmissionsCard({
  submitted,
  total,
  pendingCount,
}: {
  readonly submitted: number;
  readonly total: number;
  readonly pendingCount: number;
}) {
  const t = useTranslations("headDashboard");
  const submissionPercent = total > 0 ? Math.round((submitted / total) * PERCENT_MAX) : 0;

  return (
    <section
      className={KPI_CARD_CLASS}
      style={{ borderLeft: "3px solid var(--color-brand-accent)" }}
      aria-label={t("kpi.submissionsAria", { submitted, total, pendingCount })}
    >
      <div
        className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(var(--color-brand-accent) 0% ${submissionPercent}%, var(--color-border) ${submissionPercent}% 100%)`,
        }}
        title={t("kpi.submissionsTitle", { submitted, total, percent: submissionPercent })}
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-card)]">
          <span className="font-[family-name:var(--font-sans)] text-xs font-bold leading-none text-[var(--color-primary)]">
            {submitted}/{total}
          </span>
        </div>
      </div>
      <div className="min-w-0">
        <p className={KPI_CAPTION_CLASS}>{t("kpi.submissions")}</p>
        {pendingCount > 0 && (
          <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-status-at-risk-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--color-status-at-risk-fg)]">
            {t("kpi.pendingBadge", { count: pendingCount })}
          </span>
        )}
      </div>
    </section>
  );
}

function DeadlineCard({
  deadlineLabel,
  deadlineTime,
}: {
  readonly deadlineLabel: string;
  readonly deadlineTime: string;
}) {
  const t = useTranslations("headDashboard");
  return (
    <section
      className={KPI_CARD_CLASS}
      style={{ borderLeft: "3px solid var(--color-warning)" }}
      aria-label={t("kpi.deadlineAria", { label: deadlineLabel, time: deadlineTime })}
    >
      <div className="min-w-0">
        <p className={KPI_CAPTION_CLASS}>{t("kpi.deadline")}</p>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-[family-name:var(--font-sans)] text-xl font-bold leading-none text-[var(--color-foreground)]">
            {deadlineLabel}
          </span>
          <span className="text-[13px] text-[var(--color-muted-foreground)]">{deadlineTime}</span>
        </div>
      </div>
    </section>
  );
}

function RiskStat({
  count,
  countClassName,
  label,
}: {
  readonly count: number;
  readonly countClassName: string;
  readonly label: string;
}) {
  return (
    <span className="whitespace-nowrap">
      <span className={countClassName}>{count}</span>
      <span className="ml-1 text-xs text-[var(--color-muted-foreground)]">{label}</span>
    </span>
  );
}

const RISKS_CARD_CLASS = `${KPI_CARD_CLASS} sm:col-span-2 lg:col-span-1`;

function RisksCard({
  data,
}: {
  readonly data: Pick<
    KpiData,
    | "blockedCount"
    | "atRiskCount"
    | "issueProductCount"
    | "markedProductCount"
    | "includesDrafts"
    | "decisionCount"
  >;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const { blockedCount, atRiskCount, issueProductCount, includesDrafts, decisionCount } = data;
  const marked =
    data.markedProductCount > 0
      ? tc("statuses.markedCount", { count: data.markedProductCount })
      : null;
  const scope = t(includesDrafts ? "kpi.issueScopeWithDrafts" : "kpi.issueScope", {
    issues: blockedCount + atRiskCount,
    products: issueProductCount,
  });
  return (
    <section
      className={RISKS_CARD_CLASS}
      style={{ borderLeft: "3px solid var(--color-destructive)" }}
      aria-label={[
        t("kpi.risksAria", {
          blocked: blockedCount,
          atRisk: atRiskCount,
          decisions: decisionCount,
          scope,
        }),
        marked,
      ]
        .filter(Boolean)
        .join(". ")}
    >
      <div className="min-w-0">
        <p className={KPI_CAPTION_CLASS}>{t("kpi.risksAndBlockers")}</p>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
          <RiskStat
            count={blockedCount}
            countClassName="text-lg font-bold text-[var(--color-destructive)]"
            label={t("kpi.blockedShort")}
          />
          <RiskStat
            count={atRiskCount}
            countClassName="text-lg font-bold text-[var(--color-status-at-risk-fg)]"
            label={t("kpi.atRiskShort")}
          />
          <RiskStat
            count={decisionCount}
            countClassName="text-lg font-bold text-[var(--color-primary)]"
            label={t("kpi.decisionsUnit", { count: decisionCount })}
          />
        </div>
        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">{scope}</p>
        {marked ? (
          <p className="mt-0.5 text-xs font-medium text-[var(--color-foreground)]">{marked}</p>
        ) : null}
      </div>
    </section>
  );
}

// Slim horizontal strip so three signals sit above content without tall cards.
export function KpiCards({ data }: KpiCardsProps): JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <SubmissionsCard
        submitted={data.submitted}
        total={data.total}
        pendingCount={data.pendingCount}
      />
      <DeadlineCard deadlineLabel={data.deadlineLabel} deadlineTime={data.deadlineTime} />
      <RisksCard data={data} />
    </div>
  );
}
