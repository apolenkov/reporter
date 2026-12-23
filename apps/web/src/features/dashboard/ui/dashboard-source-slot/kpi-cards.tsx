"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { KpiData } from "../../model/dashboard";
import { KPI_CARD_CLASS, KPI_GRID_CLASS, RISKS_CARD_CLASS } from "./lead-row-format";

interface KpiCardsProps {
  readonly data: KpiData;
  readonly queueHref?: string | undefined;
  readonly risksHref?: string | undefined;
  readonly queueFiltered?: boolean | undefined;
  readonly risksExpanded?: boolean | undefined;
  readonly onRisksActivate?: (() => void) | undefined;
}

const DEFAULT_QUEUE_HREF = "?queue=pending";
const DEFAULT_RISKS_HREF = "?risks=1";
const PERCENT_MAX = 100;

const KPI_LINK_CLASS =
  "flex h-full w-full min-w-0 flex-1 items-center justify-start gap-3 rounded-[var(--radius)] p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";
const KPI_CAPTION_CLASS = "text-xs font-medium text-[var(--color-muted-foreground)]";

function SubmissionScopeLine({
  groupSubmitted,
  groupTotal,
  showGroupScope,
  submitted,
  total,
}: {
  readonly groupSubmitted: number;
  readonly groupTotal: number;
  readonly showGroupScope: boolean;
  readonly submitted: number;
  readonly total: number;
}) {
  const t = useTranslations("headDashboard");
  return (
    <p className="mt-1 min-w-0 text-xs text-[var(--color-muted-foreground)]">
      {showGroupScope ? (
        <span>
          <span>{t("kpi.groupScopeLabel")}</span>{" "}
          <span className="whitespace-nowrap">
            {t("kpi.scopeCount", { submitted: groupSubmitted, total: groupTotal })}
          </span>
        </span>
      ) : null}
      <span>
        {showGroupScope ? " ·\u00A0" : null}
        <span>{t("kpi.orgScopeLabel")}</span>{" "}
        <span className="whitespace-nowrap">{t("kpi.scopeCount", { submitted, total })}</span>
      </span>
    </p>
  );
}

function SubmissionPendingBadge({ count }: { readonly count: number }) {
  const t = useTranslations("headDashboard");
  return (
    <Badge tone="atRisk" className="mt-1 inline-block max-w-full px-2">
      <span className="whitespace-nowrap">{t("kpi.pendingBadgeCount", { count })}</span>{" "}
      <span>{t("kpi.pendingBadgeScope")}</span>
    </Badge>
  );
}

function SubmissionsCard({
  data,
  href,
  queueFiltered,
}: {
  readonly data: KpiData;
  readonly href: string;
  readonly queueFiltered: boolean;
}) {
  const t = useTranslations("headDashboard");
  const { submitted, total, groupSubmitted, groupTotal, groupPendingCount } = data;
  const showGroupScope = data.groupScopeVisible !== false;
  const ringSubmitted = showGroupScope ? groupSubmitted : submitted;
  const ringTotal = showGroupScope ? groupTotal : total;
  const submissionPercent =
    ringTotal > 0 ? Math.round((ringSubmitted / ringTotal) * PERCENT_MAX) : 0;
  const ariaLabel = showGroupScope
    ? t("kpi.submissionsAria", {
        submitted,
        total,
        groupSubmitted,
        groupTotal,
        pendingCount: groupPendingCount,
      })
    : t("kpi.submissionsOrgAria", { submitted, total });

  return (
    <section
      className={KPI_CARD_CLASS}
      style={{ borderLeft: "3px solid var(--color-brand-accent)" }}
      aria-label={ariaLabel}
    >
      <Link
        href={href}
        aria-current={queueFiltered ? "true" : undefined}
        className={KPI_LINK_CLASS}
      >
        <div
          data-testid="submission-ring"
          className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full"
          style={{
            background: `conic-gradient(var(--color-brand-accent) 0% ${submissionPercent}%, var(--color-border) ${submissionPercent}% 100%)`,
          }}
          aria-hidden="true"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-card)]">
            <span className="text-xs font-bold leading-none text-[var(--color-primary)]">
              {ringSubmitted}/{ringTotal}
            </span>
          </div>
        </div>
        <div className="min-w-0 max-w-full">
          <p className={KPI_CAPTION_CLASS}>{t("kpi.submissions")}</p>
          <SubmissionScopeLine
            groupSubmitted={groupSubmitted}
            groupTotal={groupTotal}
            showGroupScope={showGroupScope}
            submitted={submitted}
            total={total}
          />
          {showGroupScope && groupPendingCount > 0 ? (
            <SubmissionPendingBadge count={groupPendingCount} />
          ) : null}
        </div>
      </Link>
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
      className={`${KPI_CARD_CLASS} p-3`}
      style={{ borderLeft: "3px solid var(--color-warning)" }}
      aria-label={t("kpi.deadlineAria", { label: deadlineLabel, time: deadlineTime })}
    >
      <div className="min-w-0 w-full">
        <p className={KPI_CAPTION_CLASS}>{t("kpi.deadline")}</p>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xl font-bold leading-none text-[var(--color-foreground)]">
            {deadlineLabel}
          </span>
          <span className="text-compact text-[var(--color-muted-foreground)]">{deadlineTime}</span>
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

const NO_OP = (): void => undefined;

function RiskCardContent({
  data,
  scope,
  marked,
}: {
  readonly data: KpiData;
  readonly scope: string;
  readonly marked: string | null;
}) {
  const t = useTranslations("headDashboard");
  const { blockedCount, atRiskCount, decisionCount } = data;
  return (
    <div className="min-w-0 max-w-full">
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
  );
}

// Without issues the selection is part of the sentence: it says where there are none.
function useIssueScope(data: KpiData): string {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const { blockedCount, atRiskCount, issueProductCount: products, includesDrafts } = data;
  const issues = blockedCount + atRiskCount;
  if (issues === 0) return t("kpi.noIssues", { drafts: includesDrafts ? "included" : "excluded" });
  const selection = tc(includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly");
  return `${t("kpi.issueScope", { issues, products })}, ${selection}`;
}

function RisksCard({
  data,
  href,
  risksExpanded,
  onActivate,
}: {
  readonly data: KpiData;
  readonly href: string;
  readonly risksExpanded: boolean;
  readonly onActivate?: (() => void) | undefined;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const { blockedCount, atRiskCount, decisionCount } = data;
  const hasIssues = blockedCount + atRiskCount > 0;
  const marked =
    data.markedProductCount > 0
      ? tc("statuses.markedCount", { count: data.markedProductCount })
      : null;
  const scope = useIssueScope(data);
  const content = <RiskCardContent data={data} scope={scope} marked={marked} />;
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
      {hasIssues ? (
        <Link
          href={href}
          scroll={false}
          aria-expanded={risksExpanded}
          onClick={onActivate ?? NO_OP}
          className={KPI_LINK_CLASS}
        >
          {content}
        </Link>
      ) : (
        <div className="flex w-full items-center p-3">{content}</div>
      )}
    </section>
  );
}

// Slim horizontal strip so three signals sit above content without tall cards.
export function KpiCards({
  data,
  queueHref = DEFAULT_QUEUE_HREF,
  risksHref = DEFAULT_RISKS_HREF,
  queueFiltered = false,
  risksExpanded = false,
  onRisksActivate,
}: KpiCardsProps): JSX.Element {
  return (
    <div className={KPI_GRID_CLASS}>
      <SubmissionsCard data={data} href={queueHref} queueFiltered={queueFiltered} />
      <DeadlineCard deadlineLabel={data.deadlineLabel} deadlineTime={data.deadlineTime} />
      <RisksCard
        data={data}
        href={risksHref}
        risksExpanded={risksExpanded}
        onActivate={onRisksActivate}
      />
    </div>
  );
}
