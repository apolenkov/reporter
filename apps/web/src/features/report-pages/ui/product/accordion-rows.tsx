import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "../../../report-sections";
import {
  DecisionRecordContent,
  ItemRecordContent,
  RiskRecordContent,
  RowOrderNumber,
} from "../../../report-sections";
import { Gutter, Rail, RankMark, STATUS_ALIGNMENT, StatusBadge } from "./accordion-row-primitives";
import { CSS, itemRailTone, ROW_GRID, severityRailTone } from "./accordion-tokens";

function RankedItemContent({ item }: { readonly item: WeeklyReportItem }): JSX.Element {
  if (item.priorityRank == null) return <ItemRecordContent item={item} />;
  return (
    <div className="flex min-w-0 flex-wrap items-start gap-2">
      <RankMark rank={item.priorityRank} />
      {/* The text drops under the badge before it gets narrower than 12rem. */}
      <div className="min-w-0 grow basis-48">
        <ItemRecordContent item={item} />
      </div>
    </div>
  );
}

export function ItemRow({
  item,
  index,
}: {
  readonly item: WeeklyReportItem;
  readonly index?: number | undefined;
}): JSX.Element {
  return (
    <div className={ROW_GRID} data-accordion-row="item">
      <span className="flex min-h-5.5 items-center justify-center pt-px">
        {index !== undefined ? (
          <RowOrderNumber
            index={index}
            className="select-none text-xs font-semibold leading-none text-[var(--color-muted-foreground)]"
          />
        ) : null}
      </span>
      <Rail tone={item.resolution ? CSS.muted : itemRailTone(item.status)} />
      <Gutter stage={item.stage} owner={item.owner} />
      <RankedItemContent item={item} />
      {item.resolution ? <span aria-hidden="true" /> : <StatusBadge status={item.status} />}
    </div>
  );
}

export function RiskRow({ risk }: { readonly risk: WeeklyReportRisk }): JSX.Element {
  const tone = severityRailTone(risk.severity);
  return (
    <div
      id={`report-risk-${risk.id}`}
      tabIndex={-1}
      className={`${ROW_GRID} scroll-mt-28`}
      data-accordion-row="risk"
    >
      <span className="min-h-4.5" aria-hidden="true" />
      <Rail tone={tone} />
      <Gutter stage={risk.stage} owner={risk.owner} />
      <RiskRecordContent risk={risk} />
      <span aria-hidden="true" />
    </div>
  );
}

// Escalations fold into Risks & Blockers instead of a separate banner.
export function EscalationRow({
  description,
  severity,
}: {
  readonly description: string;
  readonly severity: "blocked" | "at-risk";
}): JSX.Element {
  const t = useTranslations("headReports");
  const tc = useTranslations("common");
  const isBlocked = severity === "blocked";
  const tone = severityRailTone(severity);
  return (
    <div className={ROW_GRID} data-accordion-row="escalation">
      <span className="min-h-4.5" aria-hidden="true" />
      <Rail tone={tone} />
      <Gutter stage={t("accordion.flagged")} owner="" />
      <span className="pt-px text-sm leading-snug text-[var(--color-foreground)]">
        {description}
      </span>
      <span className={STATUS_ALIGNMENT}>
        <Badge
          tone={isBlocked ? "blocked" : "atRiskMuted"}
          className="max-sm:shrink-0 whitespace-nowrap"
        >
          {isBlocked ? tc("statuses.blocked") : tc("statuses.atRisk")}
        </Badge>
      </span>
    </div>
  );
}

export function DecisionRow({
  decision,
}: {
  readonly decision: WeeklyReportDecision;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <div className={ROW_GRID} data-accordion-row="decision">
      <span className="min-h-4.5" aria-hidden="true" />
      <Rail tone="var(--color-decisions-accent)" />
      <Gutter stage={t("accordion.decision")} owner={decision.owner} />
      <DecisionRecordContent decision={decision} />
      <span aria-hidden="true" />
    </div>
  );
}
