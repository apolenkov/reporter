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
import { Gutter, Rail, RankMark, StatusBadge } from "./accordion-row-primitives";
import { CSS, itemRailTone, ROW_GRID, severityRailTone } from "./accordion-tokens";

export function ItemRow({
  item,
  index,
}: {
  readonly item: WeeklyReportItem;
  readonly index?: number | undefined;
}): JSX.Element {
  return (
    <div className={ROW_GRID} data-accordion-row="item">
      <span className="flex min-h-[22px] items-center justify-center pt-px">
        {index !== undefined ? (
          <RowOrderNumber
            index={index}
            className="select-none text-xs font-semibold tabular-nums leading-none text-[var(--color-muted-foreground)]"
          />
        ) : null}
      </span>
      <Rail tone={item.resolution ? CSS.muted : itemRailTone(item.status)} />
      <Gutter stage={item.stage} owner={item.owner} />
      {item.priorityRank != null ? (
        <div className="flex min-w-0 flex-wrap items-start gap-2">
          <RankMark rank={item.priorityRank} />
          <div className="min-w-0 flex-1">
            <ItemRecordContent item={item} />
          </div>
        </div>
      ) : (
        <ItemRecordContent item={item} />
      )}
      {item.resolution ? <span aria-hidden="true" /> : <StatusBadge status={item.status} />}
    </div>
  );
}

export function RiskRow({ risk }: { readonly risk: WeeklyReportRisk }): JSX.Element {
  const tone = severityRailTone(risk.severity);
  return (
    <div className={ROW_GRID} data-accordion-row="risk">
      <span className="min-h-[18px]" aria-hidden="true" />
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
      <span className="min-h-[18px]" aria-hidden="true" />
      <Rail tone={tone} />
      <Gutter stage={t("accordion.flagged")} owner="" />
      <span className="pt-px text-[14.5px] leading-snug text-[var(--color-foreground)]">
        {description}
      </span>
      <span className="flex justify-start pt-px sm:justify-end">
        <span
          className="whitespace-nowrap rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
          style={
            isBlocked
              ? {
                  background: CSS.statusBlockedBg,
                  color: CSS.destructive,
                }
              : {
                  background: "var(--color-surface-muted)",
                  color: CSS.statusAtRiskFg,
                }
          }
        >
          {isBlocked ? tc("statuses.blocked") : tc("statuses.atRisk")}
        </span>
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
      <span className="min-h-[18px]" aria-hidden="true" />
      <Rail tone="var(--color-decisions-accent)" />
      <Gutter stage={t("accordion.decision")} owner={decision.owner} />
      <DecisionRecordContent decision={decision} />
      <span aria-hidden="true" />
    </div>
  );
}
