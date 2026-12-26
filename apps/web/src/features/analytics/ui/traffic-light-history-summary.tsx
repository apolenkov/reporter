import {
  type AnalyticsPeriod,
  canonicalStatusSchema,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";
import { statusLabel } from "../../../shared/lib/status/status-presentation";

interface StatusCountInput {
  readonly rows: TrafficLightHistoryOutput["rows"];
  readonly index: number;
}

function statusCountsText(
  { rows, index }: StatusCountInput,
  locale: ReturnType<typeof useAppLocale>,
  t: AppTranslator<"headDashboard">,
): string {
  return canonicalStatusSchema.options
    .map((status) => ({
      status,
      count: rows.filter((row) => trafficLightToCanonical(row.statuses[index]) === status).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }, i) => {
      if (status === "empty") {
        return i === 0
          ? t("trends.summaryFirstNoStatus", { count })
          : t("trends.summaryOtherNoStatus", { count });
      }
      const label = statusLabel(status, "screen", locale).toLowerCase();
      return i === 0
        ? t("trends.summaryFirstItem", { count, status: label })
        : t("trends.summaryOtherItem", { count, status: label });
    })
    .join(", ");
}

export function LatestPeriodSummary({
  period,
  rows,
  index,
}: StatusCountInput & { readonly period: AnalyticsPeriod }): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return (
    <p className="mb-3 text-sm text-muted-foreground">
      {t("trends.periodSummary", {
        range: formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale),
        counts: statusCountsText({ rows, index }, locale, t),
      })}
    </p>
  );
}
