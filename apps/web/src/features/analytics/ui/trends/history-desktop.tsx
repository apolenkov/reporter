"use client";
import {
  type AnalyticsPeriod,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import { groupHistoryRows } from "../../model/periods/trends-changes";
import type { TrendsDisplayColumn } from "../../model/periods/trends-columns";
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
} from "../analytics-table";
import { StatusChange, UnchangedRows, useUnchangedLabel } from "./trends-changes-block";
import { PeriodReportLink, StatusReportLink } from "./trends-links";
type HistoryRow = TrafficLightHistoryOutput["rows"][number];

const LATEST_CELL_CLASS = "bg-[var(--color-surface-muted)]";

function LatestNotes({ row, index }: { readonly row: HistoryRow; readonly index: number }) {
  const t = useTranslations("headDashboard");
  const risks = row.newRiskCounts[index] ?? 0;
  return (
    <>
      {index > 0 && (
        <StatusChange
          previous={trafficLightToCanonical(row.statuses[index - 1])}
          current={trafficLightToCanonical(row.statuses[index])}
        />
      )}
      {risks > 0 && (
        <span className="basis-full text-compact text-muted-foreground">
          {" "}
          {t("trends.newRisksCount", { count: risks })}
        </span>
      )}
    </>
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
  return (
    <DataCell className={`${STATUS_CELL_CLASS} ${latest ? LATEST_CELL_CLASS : ""}`}>
      <div className="flex flex-wrap items-center gap-x-2">
        <StatusReportLink
          projectName={row.projectName}
          periodStart={period.periodStart}
          periodEnd={period.periodEnd}
          reportId={period.reportId}
          status={trafficLightToCanonical(row.statuses[index])}
        />{" "}
        {latest && <LatestNotes row={row} index={index} />}
      </div>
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
  rows,
  columns,
  latestIndex,
}: {
  readonly rows: readonly HistoryRow[];
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}) {
  return rows.map((row) => (
    <tr key={row.projectId}>
      <StickyRowHeader>{row.projectName}</StickyRowHeader>
      <HistoryRowCells row={row} columns={columns} latestIndex={latestIndex} />
    </tr>
  ));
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

interface DesktopHistoryProps extends Pick<
  TrafficLightHistoryOutput,
  "periods" | "rows" | "openRisks"
> {
  readonly headingId: string;
  readonly columns: PeriodColumns;
}

interface GroupedRowsProps {
  readonly rows: readonly HistoryRow[];
  readonly columns: PeriodColumns;
  readonly latestIndex: number;
}

function GroupedRows({ rows, columns, latestIndex }: GroupedRowsProps) {
  const t = useTranslations("headDashboard");
  const grouped = groupHistoryRows(rows, latestIndex);
  const unchangedLabel = useUnchangedLabel(grouped.unchanged, latestIndex);
  return (
    <tbody>
      <HistoryBodyRows rows={grouped.attention} columns={columns} latestIndex={latestIndex} />
      <UnchangedRows
        label={unchangedLabel}
        count={grouped.unchanged.length}
        columnCount={columns.length + 1}
      >
        <HistoryBodyRows rows={grouped.unchanged} columns={columns} latestIndex={latestIndex} />
      </UnchangedRows>
      <UnchangedRows
        label={t("trends.noStatusProducts", { count: grouped.noStatus.length })}
        count={grouped.noStatus.length}
        columnCount={columns.length + 1}
      >
        <HistoryBodyRows rows={grouped.noStatus} columns={columns} latestIndex={latestIndex} />
      </UnchangedRows>
    </tbody>
  );
}

export function HistoryDesktop({
  periods,
  rows,
  openRisks,
  headingId,
  columns,
}: DesktopHistoryProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const latestIndex = periods.length - 1;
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
      <GroupedRows rows={rows} columns={columns} latestIndex={latestIndex} />
      <OpenRisksRow openRisks={openRisks} columns={columns} latestIndex={latestIndex} />
    </AnalyticsTable>
  );
}
