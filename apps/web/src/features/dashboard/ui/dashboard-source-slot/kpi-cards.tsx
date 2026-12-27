"use client";

import { OctagonX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { JSX, MouseEvent, ReactNode } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { figureScopeText } from "../../../../shared/lib/format/figure-scope";
import type { BlockedAtRiskItem, KpiData } from "../../model/dashboard";
import { KPI_CARD_CLASS, KPI_GRID_CLASS, KpiTile, KpiTileBody } from "../week-page/kpi-tile";

interface KpiCardsProps {
  readonly data: KpiData;
  readonly queueHref?: string | undefined;
  readonly onQueueActivate?: (() => void) | undefined;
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

function submissionsText(data: KpiData, t: AppTranslator<"headDashboard">) {
  const { submitted, total, groupSubmitted, groupTotal, groupPendingCount } = data;
  if (data.groupScopeVisible === false) {
    return {
      value: t("kpi.scopeCount", { submitted, total }),
      note: t("kpi.sentOrg"),
      ariaLabel: t("kpi.submissionsOrgAria", { submitted, total }),
    };
  }
  return {
    value: t("kpi.scopeCount", { submitted: groupSubmitted, total: groupTotal }),
    note: t("kpi.sentGroup", { submitted, total }),
    ariaLabel: t("kpi.submissionsAria", {
      submitted,
      total,
      groupSubmitted,
      groupTotal,
      pendingCount: groupPendingCount,
    }),
  };
}

function opensHere(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function SubmissionsTile({
  data,
  queueHref = DEFAULT_QUEUE_HREF,
  queueFiltered,
  onQueueActivate,
}: KpiCardsProps) {
  const t = useTranslations("headDashboard");
  const { value, note, ariaLabel } = submissionsText(data, t);
  return (
    <section className={KPI_CARD_CLASS} aria-label={ariaLabel}>
      <Link
        href={queueHref}
        scroll={false}
        aria-current={queueFiltered ? "true" : undefined}
        onClick={(event) => {
          if (opensHere(event)) onQueueActivate?.();
        }}
        className="flex h-full min-w-0 flex-col rounded-[var(--radius)] px-3 py-3 hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:px-4"
      >
        <KpiTileBody value={value} note={note} tone="plain" />
      </Link>
    </section>
  );
}

const ISSUE_LOOK = {
  blocked: { tone: "blocked", Icon: OctagonX },
  "at-risk": { tone: "risk", Icon: TriangleAlert },
} as const;

function issueWording(
  data: KpiData,
  severity: BlockedAtRiskItem["severity"],
  t: AppTranslator<"headDashboard">,
) {
  if (severity === "blocked") {
    const count = data.blockedCount;
    return { count, word: t("kpi.blockerWord", { count }) };
  }
  const count = data.atRiskCount;
  return { count, word: t("kpi.riskWord", { count }) };
}

function issueProducts(
  data: KpiData,
  items: readonly BlockedAtRiskItem[] | undefined,
  severity: BlockedAtRiskItem["severity"],
) {
  if (!items) return data.issueProductCount;
  const matching = items.filter((item) => item.severity === severity);
  return new Set(matching.map((item) => item.productId)).size;
}

interface IssueTileProps {
  readonly severity: BlockedAtRiskItem["severity"];
  readonly data: KpiData;
  readonly items: readonly BlockedAtRiskItem[] | undefined;
  readonly href: string;
  readonly expanded: boolean;
  readonly onActivate: (() => void) | undefined;
}

function IssueTile({ severity, data, items, href, expanded, onActivate }: IssueTileProps) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const { count, word } = issueWording(data, severity, t);
  const products = issueProducts(data, items, severity);
  const { tone, Icon } = ISSUE_LOOK[severity];
  if (count === 0) {
    const drafts = data.includesDrafts ? "included" : "excluded";
    return <KpiTile value={count} word={word} note={t("kpi.nothing", { drafts })} tone="calm" />;
  }
  const productsNote = t("kpi.inProducts", { count: products });
  const note = `${productsNote}, ${figureScopeText(data.includesDrafts, tc)}`;
  return (
    <KpiTile
      value={count}
      word={word}
      note={note}
      tone={tone}
      icon={<Icon aria-hidden="true" className="size-7 shrink-0" />}
      href={href}
      expanded={expanded}
      onActivate={onActivate}
    />
  );
}

export function KpiCards(props: KpiCardsProps): JSX.Element {
  const {
    data,
    risksHref = DEFAULT_RISKS_HREF,
    risksExpanded = false,
    onRisksActivate,
    items,
    returns,
  } = props;
  const risk = {
    data,
    items,
    href: risksHref,
    expanded: risksExpanded,
    onActivate: onRisksActivate,
  };
  return (
    <div className={KPI_GRID_CLASS}>
      <SubmissionsTile {...props} />
      <IssueTile severity="blocked" {...risk} />
      <IssueTile severity="at-risk" {...risk} />
      {returns}
    </div>
  );
}
