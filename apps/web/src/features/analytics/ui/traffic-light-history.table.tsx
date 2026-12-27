"use client";

import type { AnalyticsPeriod, TrafficLightHistoryOutput } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  buildTrendsDisplayColumns,
  type TrendsDisplayColumn,
} from "../model/periods/trends-columns";
import { AnalyticsOmissionNotes } from "./analytics-omission-notes/analytics-omission-notes";
import { LatestPeriodSummary } from "./traffic-light-history-summary";
import { HistoryDesktop } from "./trends/history-desktop";
import { MobileHistory, useMobileHistory } from "./trends/mobile-history";

const PREVIOUS_PERIOD = -2;
type HistoryTableProps = Pick<TrafficLightHistoryOutput, "periods" | "rows" | "openRisks"> & {
  readonly headingId: string;
  readonly today?: string;
  readonly newRisksWithoutProduct?: TrafficLightHistoryOutput["newRisksWithoutProduct"];
};

function HistoryGrid(
  props: HistoryTableProps & {
    readonly columns: readonly TrendsDisplayColumn<AnalyticsPeriod>[];
    readonly mobile: boolean | undefined;
  },
) {
  if (props.rows.length === 0) return null;
  return (
    <>
      {props.mobile !== false && (
        <MobileHistory
          rows={props.rows}
          columns={props.columns}
          latestIndex={props.periods.length - 1}
          openRisks={props.openRisks}
        />
      )}
      {props.mobile !== true && (
        <div className="[@media(width<=48rem)]:hidden">
          <HistoryDesktop {...props} />
        </div>
      )}
    </>
  );
}

function HistoryContent(
  props: HistoryTableProps & {
    readonly latestPeriod: AnalyticsPeriod;
    readonly mobile: boolean | undefined;
  },
) {
  const { periods, rows, latestPeriod } = props;
  const columns = buildTrendsDisplayColumns(periods, props.today);
  const displayedPeriods = columns.flatMap((column) =>
    column.kind === "period" ? [column.period] : [],
  );
  return (
    <>
      <LatestPeriodSummary
        period={latestPeriod}
        previous={periods.at(PREVIOUS_PERIOD)}
        rows={rows}
        index={periods.length - 1}
        otherNewRisks={props.newRisksWithoutProduct?.at(-1) ?? 0}
      />
      <HistoryGrid {...props} columns={columns} />
      <AnalyticsOmissionNotes periods={displayedPeriods} />
    </>
  );
}

export function TrafficLightHistoryTable(props: HistoryTableProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const mobile = useMobileHistory();
  const latestPeriod = props.periods.at(-1);
  if (latestPeriod === undefined) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{t("trends.noPublishedPeriods")}</p>
        <AnalyticsOmissionNotes periods={props.periods} />
      </>
    );
  }
  return <HistoryContent {...props} latestPeriod={latestPeriod} mobile={mobile} />;
}
