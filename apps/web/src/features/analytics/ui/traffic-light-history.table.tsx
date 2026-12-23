"use client";

import {
  type AnalyticsPeriod,
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  canonicalStatusSchema,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";
import { compareBySeverityThenName } from "../../../shared/lib/status/status-order";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import {
  buildTrendsDisplayColumns,
  type TrendsDisplayColumn,
} from "../model/periods/trends-columns";
import { AnalyticsOmissionNotes } from "./analytics-omission-notes";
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

function LatestPeriodSummary({
  period,
  rows,
  index,
}: {
  readonly period: AnalyticsPeriod;
  readonly rows: TrafficLightHistoryOutput["rows"];
  readonly index: number;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const counts = canonicalStatusSchema.options
    .map((status) => ({
      status,
      count: rows.filter((row) => trafficLightToCanonical(row.statuses[index]) === status).length,
    }))
    .filter(({ count }) => count > 0);
  const formattedCounts = counts
    .map(({ status, count }, i) => {
      const label = statusLabel(status, "screen", locale).toLowerCase();
      return i === 0
        ? t("trends.summaryFirstItem", { count, status: label })
        : t("trends.summaryOtherItem", { count, status: label });
    })
    .join(", ");
  return (
    <p className="mb-3 text-sm text-muted-foreground">
      {t("trends.periodSummary", {
        range: formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale),
        counts: formattedCounts,
      })}
    </p>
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

function HistoryHeaderRow({
  columns,
  latestIndex,
}: {
  readonly columns: readonly TrendsDisplayColumn<AnalyticsPeriod>[];
  readonly latestIndex: number;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return (
    <thead>
      <tr>
        <StickyColumnHeader>{t("trends.colProject")}</StickyColumnHeader>
        {columns.map((column) =>
          column.kind === "gap" ? (
            <GapColumnHeader key={column.key} />
          ) : (
            <ColumnHeader
              key={column.period.periodEnd}
              ariaLabel={
                column.index === latestIndex
                  ? `${formatPeriodRangeWithYear(column.period.periodStart, column.period.periodEnd, locale)} ${t("trends.latestWeek")}`
                  : undefined
              }
              className={column.index === latestIndex ? LATEST_CELL_CLASS : ""}
            >
              <PeriodReportLink
                periodStart={column.period.periodStart}
                periodEnd={column.period.periodEnd}
                reportId={column.period.reportId}
              />
              {column.index === latestIndex ? (
                <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
                  {" "}
                  {t("trends.latestWeek")}
                </span>
              ) : null}
            </ColumnHeader>
          ),
        )}
      </tr>
    </thead>
  );
}

function HistoryBodyRows({
  rankedRows,
  columns,
  latestIndex,
}: {
  readonly rankedRows: readonly { readonly row: HistoryRow }[];
  readonly columns: readonly TrendsDisplayColumn<AnalyticsPeriod>[];
  readonly latestIndex: number;
}) {
  return (
    <tbody>
      {rankedRows.map(({ row }) => (
        <tr key={row.projectId}>
          <StickyRowHeader>{row.projectName}</StickyRowHeader>
          {columns.map((column) =>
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
          )}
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
  readonly columns: readonly TrendsDisplayColumn<AnalyticsPeriod>[];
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

export function TrafficLightHistoryTable({
  periods,
  rows,
  openRisks,
  headingId,
  today,
}: Pick<TrafficLightHistoryOutput, "periods" | "rows" | "openRisks"> & {
  readonly headingId: string;
  readonly today?: string;
}): JSX.Element {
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

  const latestIndex = periods.length - 1;
  // Same order as the report overview: latest status by severity, then name.
  const rankedRows = rows
    .map((row) => ({
      row,
      status: trafficLightToCanonical(row.statuses[latestIndex]),
      name: row.projectName,
    }))
    .toSorted(compareBySeverityThenName);
  const displayColumns = buildTrendsDisplayColumns(periods, today);
  const columnKinds = displayColumns.map((column): AnalyticsColumnKind =>
    column.kind === "gap" ? "gap" : "data",
  );
  const displayedPeriods = displayColumns.flatMap((column) =>
    column.kind === "period" ? [column.period] : [],
  );

  return (
    <>
      <LatestPeriodSummary period={latestPeriod} rows={rows} index={latestIndex} />
      <AnalyticsTable
        headingId={headingId}
        caption={t("trends.historyCaption")}
        columns={columnKinds}
        showScrollHint={periods.length > 1}
      >
        <HistoryHeaderRow columns={displayColumns} latestIndex={latestIndex} />
        <HistoryBodyRows
          rankedRows={rankedRows}
          columns={displayColumns}
          latestIndex={latestIndex}
        />
        <OpenRisksRow openRisks={openRisks} columns={displayColumns} latestIndex={latestIndex} />
      </AnalyticsTable>
      <AnalyticsOmissionNotes periods={displayedPeriods} />
    </>
  );
}
