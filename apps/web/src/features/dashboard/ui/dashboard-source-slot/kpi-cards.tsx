"use client";

import { OctagonX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { BlockedAtRiskItem, KpiData } from "../../model/dashboard";
import { KPI_CARD_CLASS, KPI_GRID_CLASS, KpiTile, KpiTileBody } from "../week-page/kpi-tile";

interface KpiCardsProps {
  readonly data: KpiData;
  readonly queueHref?: string | undefined;
  readonly risksHref?: string | undefined;
  readonly queueFiltered?: boolean | undefined;
  readonly risksExpanded?: boolean | undefined;
  readonly onRisksActivate?: (() => void) | undefined;
  readonly items?: readonly BlockedAtRiskItem[] | undefined;
  // The returns tile reads its own request queue.
  readonly returns?: ReactNode;
}

const DEFAULT_QUEUE_HREF = "?queue=pending";
const DEFAULT_RISKS_HREF = "?risks=1";

function SubmissionsTile({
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
  const value = showGroupScope
    ? t("kpi.scopeCount", { submitted: groupSubmitted, total: groupTotal })
    : t("kpi.scopeCount", { submitted, total });
  const note = showGroupScope ? t("kpi.sentGroup", { submitted, total }) : t("kpi.sentOrg");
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
    <section className={KPI_CARD_CLASS} aria-label={ariaLabel}>
      <Link
        href={href}
        scroll={false}
        aria-current={queueFiltered ? "true" : undefined}
        className="flex h-full min-w-0 flex-col rounded-[var(--radius)] px-3 py-3 hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:px-4"
      >
        <KpiTileBody value={value} note={note} tone="plain" />
      </Link>
    </section>
  );
}

function IssueTile({
  severity,
  data,
  items,
  href,
  expanded,
  onActivate,
}: {
  readonly severity: BlockedAtRiskItem["severity"];
  readonly data: KpiData;
  readonly items: readonly BlockedAtRiskItem[] | undefined;
  readonly href: string;
  readonly expanded: boolean;
  readonly onActivate: (() => void) | undefined;
}) {
  const t = useTranslations("headDashboard");
  const blocked = severity === "blocked";
  const count = blocked ? data.blockedCount : data.atRiskCount;
  const products = items
    ? new Set(items.filter((item) => item.severity === severity).map((item) => item.productId)).size
    : data.issueProductCount;
  const word = blocked ? t("kpi.blockerWord", { count }) : t("kpi.riskWord", { count });
  const Icon = blocked ? OctagonX : TriangleAlert;
  if (count === 0) {
    const drafts = data.includesDrafts ? "included" : "excluded";
    return <KpiTile value={count} word={word} note={t("kpi.nothing", { drafts })} tone="calm" />;
  }
  return (
    <KpiTile
      value={count}
      word={word}
      note={t("kpi.inProducts", { count: products })}
      tone={blocked ? "blocked" : "risk"}
      icon={<Icon aria-hidden="true" className="size-7 shrink-0" />}
      href={href}
      expanded={expanded}
      onActivate={onActivate}
    />
  );
}

export function KpiCards({
  data,
  queueHref = DEFAULT_QUEUE_HREF,
  risksHref = DEFAULT_RISKS_HREF,
  queueFiltered = false,
  risksExpanded = false,
  onRisksActivate,
  items,
  returns,
}: KpiCardsProps): JSX.Element {
  const risk = {
    data,
    items,
    href: risksHref,
    expanded: risksExpanded,
    onActivate: onRisksActivate,
  };
  return (
    <div className={KPI_GRID_CLASS}>
      <SubmissionsTile data={data} href={queueHref} queueFiltered={queueFiltered} />
      <IssueTile severity="blocked" {...risk} />
      <IssueTile severity="at-risk" {...risk} />
      {returns}
    </div>
  );
}
