"use client";

import {
  type AnalyticsPeriod,
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";
import { compareBySeverityThenName } from "../../../shared/lib/status/status-order";
import {
  buildTrendsDisplayColumns,
  type TrendsDisplayColumn,
} from "../model/periods/trends-columns";
import { AnalyticsOmissionNotes } from "./analytics-omission-notes/analytics-omission-notes";
import {
  type AnalyticsColumnKind,
  AnalyticsTable,
  ColumnHeader,
  DataCell,
  GapCell,
  GapColumnHeader,
  STATUS_CELL_CLASS,
  StickyColumnHeader,
  StickyRowHeader,
} from "./analytics-table";
import { LatestPeriodSummary } from "./traffic-light-history-summary";
import { PeriodReportLink, StatusReportLink } from "./trends/trends-links";

type HistoryRow = TrafficLightHistoryOutput["rows"][number];

const LATEST_CELL_CLASS = "bg-[var(--color-surface-muted)]";

function StatusChange({
  previous,
  current,
}: {
  readonly previous: CanonicalStatus;
  readonly current: CanonicalStatus;
}) {
  const t = useTranslations("headDashboard");
  if (previous === "empty" || current === "empty" || previous === current) return null;
  const recovered = CANONICAL_STATUS_PRECEDENCE[current] < CANONICAL_STATUS_PRECEDENCE[previous];
  return (
    <span className="ml-2 text-compact text-muted-foreground">
      <span aria-hidden="true">{recovered ? "↑" : "↓"}</span>{" "}
      {recovered ? t("trends.recovered") : t("trends.slipped")}
    </span>
  );
}

function HistoryCell({
  row,
  period,
  index,
  latest,
}: {
  readonly row: HistoryRow;
  readonly period: AnalyticsPeriod;
  readonly index: number;
  readonly latest: boolean;
}) {
  const canonical = trafficLightToCanonical(row.statuses[index] ?? null);
  return (
    <DataCell className={`${STATUS_CELL_CLASS} ${latest ? LATEST_CELL_CLASS : ""}`}>
      <StatusReportLink
        projectName={row.projectName}
        periodStart={period.periodStart}
        periodEnd={period.periodEnd}
        reportId={period.reportId}
        status={canonical}
      />{" "}
      {latest && index > 0 ? (
        <StatusChange
          previous={trafficLightToCanonical(row.statuses[index - 1])}
          current={canonical}
        />
      ) : null}
    </DataCell>
  );
}

type PeriodColumns = readonly TrendsDisplayColumn<AnalyticsPeriod>[];

function LatestBadge() {
  const t = useTranslations("headDashboard");
  return (
    <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
      {" "}
      {t("trends.latestWeek")}
    </span>
  );
}

function PeriodHeaderCell({
  period,
  latest,
}: {
  readonly period: AnalyticsPeriod;
  readonly latest: boolean;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return (
    <ColumnHeader
      ariaLabel={
        latest
          ? `${formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale)} ${t("trends.latestWeek")}`
          : undefined
      }
      className={latest ? LATEST_CELL_CLASS : ""}
    >
      <PeriodReportLink
        periodStart={period.periodStart}
        periodEnd={period.periodEnd}
        reportId={period.reportId}
      />
      {latest ? <LatestBadge /> : null}
    </ColumnHeader>
  );
}

function HistoryHeaderRow({
  columns,
  latestIndex,
}: {
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}) {
  const t = useTranslations("headDashboard");
  return (
    <thead>
      <tr>
        <StickyColumnHeader>{t("trends.colProject")}</StickyColumnHeader>
        {columns.map((column) =>
          column.kind === "gap" ? (
            <GapColumnHeader key={column.key} />
          ) : (
            <PeriodHeaderCell
              key={column.period.periodEnd}
              period={column.period}
              latest={column.index === latestIndex}
            />
          ),
        )}
      </tr>
    </thead>
  );
}

function HistoryRowCells({
  row,
  columns,
  latestIndex,
}: {
  readonly row: HistoryRow;
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}) {
  return columns.map((column) =>
    column.kind === "gap" ? (
      <GapCell key={column.key} />
    ) : (
      <HistoryCell
        key={column.period.periodEnd}
        row={row}
        period={column.period}
        index={column.index}
        latest={column.index === latestIndex}
      />
    ),
  );
}

function HistoryBodyRows({
  rankedRows,
  columns,
  latestIndex,
}: {
  readonly rankedRows: readonly { readonly row: HistoryRow }[];
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}) {
  return (
    <tbody>
      {rankedRows.map(({ row }) => (
        <tr key={row.projectId}>
          <StickyRowHeader>{row.projectName}</StickyRowHeader>
          <HistoryRowCells row={row} columns={columns} latestIndex={latestIndex} />
        </tr>
      ))}
    </tbody>
  );
}

function OpenRisksRow({
  openRisks,
  columns,
  latestIndex,
}: {
  readonly openRisks: TrafficLightHistoryOutput["openRisks"];
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}) {
  const t = useTranslations("headDashboard");
  return (
    <tfoot>
      <tr className="border-t">
        <StickyRowHeader>{t("trends.openRisks")}</StickyRowHeader>
        {columns.map((column) =>
          column.kind === "gap" ? (
            <GapCell key={column.key} />
          ) : (
            <DataCell
              key={column.period.periodEnd}
              className={`font-semibold ${column.index === latestIndex ? LATEST_CELL_CLASS : ""}`}
            >
              {openRisks[column.index] ?? 0}
            </DataCell>
          ),
        )}
      </tr>
    </tfoot>
  );
}

type HistoryTableProps = Pick<TrafficLightHistoryOutput, "periods" | "rows" | "openRisks"> & {
  readonly headingId: string;
  readonly today?: string;
};

// Same order as the report overview: latest status by severity, then name.
function rankByLatestStatus(rows: TrafficLightHistoryOutput["rows"], latestIndex: number) {
  return rows
    .map((row) => ({
      row,
      status: trafficLightToCanonical(row.statuses[latestIndex]),
      name: row.projectName,
    }))
    .toSorted(compareBySeverityThenName);
}

function HistoryGrid({
  periods,
  rows,
  openRisks,
  headingId,
  columns,
}: HistoryTableProps & { readonly columns: PeriodColumns }) {
  const t = useTranslations("headDashboard");
  const latestIndex = periods.length - 1;
  const rankedRows = rankByLatestStatus(rows, latestIndex);
  const columnKinds = columns.map((column): AnalyticsColumnKind => {
    if (column.kind === "gap") return "gap";
    return column.index === latestIndex && latestIndex > 0 ? "change" : "data";
  });
  return (
    <AnalyticsTable
      headingId={headingId}
      caption={t("trends.historyCaption")}
      columns={columnKinds}
      showScrollHint={periods.length > 1}
    >
      <HistoryHeaderRow columns={columns} latestIndex={latestIndex} />
      <HistoryBodyRows rankedRows={rankedRows} columns={columns} latestIndex={latestIndex} />
      <OpenRisksRow openRisks={openRisks} columns={columns} latestIndex={latestIndex} />
    </AnalyticsTable>
  );
}

export function TrafficLightHistoryTable(props: HistoryTableProps): JSX.Element {
  const { periods, rows } = props;
  const t = useTranslations("headDashboard");
  const latestPeriod = periods.at(-1);
  if (latestPeriod === undefined || rows.length === 0) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{t("trends.noPublishedPeriods")}</p>
        <AnalyticsOmissionNotes periods={periods} />
      </>
    );
  }

  const columns = buildTrendsDisplayColumns(periods, props.today);
  const displayedPeriods = columns.flatMap((column) =>
    column.kind === "period" ? [column.period] : [],
  );

  return (
    <>
      <LatestPeriodSummary period={latestPeriod} rows={rows} index={periods.length - 1} />
      <HistoryGrid {...props} columns={columns} />
      <AnalyticsOmissionNotes periods={displayedPeriods} />
    </>
  );
}
