import {
  type AnalyticsPeriod,
  type CanonicalStatus,
  canonicalStatusSchema,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";

interface StatusCountInput {
  readonly rows: TrafficLightHistoryOutput["rows"];
  readonly index: number;
}

const COUNT_KEYS = {
  blocked: "trends.summaryBlocked",
  "at-risk": "trends.summaryAtRisk",
  "on-track": "trends.summaryOnTrack",
  empty: "trends.summaryNoStatus",
} as const satisfies Record<CanonicalStatus, string>;

const FIRST_COUNT_KEYS = {
  blocked: "trends.summaryBlocked",
  "at-risk": "trends.summaryFirstAtRisk",
  "on-track": "trends.summaryFirstOnTrack",
  empty: "trends.summaryFirstNoStatus",
} as const satisfies Record<CanonicalStatus, string>;

function statusCountsText(
  { rows, index }: StatusCountInput,
  t: AppTranslator<"headDashboard">,
): string {
  return canonicalStatusSchema.options
    .map((status) => ({
      status,
      count: rows.filter((row) => trafficLightToCanonical(row.statuses[index]) === status).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }, position) =>
      t((position === 0 ? FIRST_COUNT_KEYS : COUNT_KEYS)[status], { count }),
    )
    .join(", ");
}

interface SummaryProps extends StatusCountInput {
  readonly period: AnalyticsPeriod;
  readonly previous?: AnalyticsPeriod | undefined;
  readonly otherNewRisks: number;
}

function SummaryCounts({ period, rows, index }: Pick<SummaryProps, "period" | "rows" | "index">) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  if (rows.length === 0) return <p>{t("trends.noProductStatuses")}</p>;
  return (
    <p>
      {t("trends.periodSummary", {
        range: formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale),
        counts: statusCountsText({ rows, index }, t),
      })}
    </p>
  );
}

function ComparisonDate({ previous }: Pick<SummaryProps, "previous">) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return previous ? (
    <p>
      {t("trends.comparedWith", {
        previous: formatPeriodRangeWithYear(previous.periodStart, previous.periodEnd, locale),
      })}
    </p>
  ) : (
    <p>{t("trends.changesNoComparison")}</p>
  );
}

function OtherRisks({ count }: { readonly count: number }) {
  const t = useTranslations("headDashboard");
  if (count === 0) return null;
  return (
    <p>
      {t("trends.newRisksLine", {
        project: t("trends.risksWithoutProduct"),
        risks: t("trends.newRisksCount", { count }),
      })}
    </p>
  );
}

// Four ordinary summary lines, five in a small column, up to ten when
// larger text makes the available measure very narrow. Longer content can grow.
export function HistorySummaryFrame({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className="mb-3 @container">
      <div className="min-h-[5.75rem] @max-[40rem]:min-h-[7rem] @max-[18rem]:min-h-[13.25rem] space-y-1 text-sm text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

export function LatestPeriodSummary({
  period,
  previous,
  rows,
  index,
  otherNewRisks,
}: SummaryProps): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <HistorySummaryFrame>
      {previous && <h3 className="font-semibold text-foreground">{t("trends.changesTitle")}</h3>}
      <ComparisonDate previous={previous} />
      <OtherRisks count={otherNewRisks} />
      <SummaryCounts period={period} rows={rows} index={index} />
    </HistorySummaryFrame>
  );
}
