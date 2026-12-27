"use client";

import {
  type AnalyticsPeriod,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import { type JSX, type ReactNode, useState, useSyncExternalStore } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { groupHistoryRows } from "../../model/periods/trends-changes";
import type { TrendsDisplayColumn } from "../../model/periods/trends-columns";
import { StatusChange } from "./trends-changes-block";
import { PeriodReportLink, StatusReportLink } from "./trends-links";

const NARROW = "(width <= 48rem)";
const VISIBLE_PERIODS = 3;
type HistoryRow = TrafficLightHistoryOutput["rows"][number];
type Columns = readonly TrendsDisplayColumn<AnalyticsPeriod>[];

function subscribe(change: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", change);
  return () => {
    query.removeEventListener("change", change);
  };
}

export function useMobileHistory(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW).matches,
    () => false,
  );
}

function splitColumns(columns: Columns) {
  const actualIndices = columns.flatMap((column, index) =>
    column.kind === "period" ? [index] : [],
  );
  const boundary = actualIndices[VISIBLE_PERIODS] ?? columns.length;
  return { recent: columns.slice(0, boundary), older: columns.slice(boundary) };
}

function ChangeLine({ row, index }: { readonly row: HistoryRow; readonly index: number }) {
  const t = useTranslations("headDashboard");
  const previous = trafficLightToCanonical(row.statuses[index - 1]);
  const current = trafficLightToCanonical(row.statuses[index]);
  const risks = row.newRiskCounts[index] ?? 0;
  return (
    <div className="flex flex-wrap gap-x-2 text-compact text-muted-foreground">
      <StatusChange previous={previous} current={current} />
      {risks > 0 && <span>{t("trends.newRisksCount", { count: risks })}</span>}
    </div>
  );
}

function StatusWeeks({ row, columns }: { readonly row: HistoryRow; readonly columns: Columns }) {
  const t = useTranslations("headDashboard");
  return (
    <ol className="min-w-0 space-y-2">
      {columns.map((column) =>
        column.kind === "gap" ? (
          <li key={column.key} className="text-compact text-muted-foreground">
            {t("trends.noReports")}
          </li>
        ) : (
          <li
            key={column.period.periodEnd}
            className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
          >
            <PeriodReportLink {...column.period} className="text-compact" />
            <StatusReportLink
              projectName={row.projectName}
              {...column.period}
              status={trafficLightToCanonical(row.statuses[column.index])}
            />
          </li>
        ),
      )}
    </ol>
  );
}

function HistoryDisclosure({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      onToggle={(event) => {
        setExpanded(event.currentTarget.open);
      }}
    >
      <summary className="min-h-11 cursor-pointer text-sm font-semibold text-primary">
        {label}
      </summary>
      {expanded && children}
    </details>
  );
}

function ProductCard({
  row,
  columns,
  latestIndex,
}: {
  readonly row: HistoryRow;
  readonly columns: Columns;
  readonly latestIndex: number;
}) {
  const t = useTranslations("headDashboard");
  const { recent, older } = splitColumns(columns);
  return (
    <li aria-label={row.projectName} className="min-w-0 space-y-2 border-b border-border py-3">
      <h3 className="break-words text-sm font-semibold">{row.projectName}</h3>
      <ChangeLine row={row} index={latestIndex} />
      <StatusWeeks row={row} columns={recent} />
      {older.length > 0 && (
        <HistoryDisclosure label={t("trends.allWeeks")}>
          <StatusWeeks row={row} columns={older} />
        </HistoryDisclosure>
      )}
    </li>
  );
}

interface MobileHistoryProps {
  readonly rows: readonly HistoryRow[];
  readonly columns: Columns;
  readonly latestIndex: number;
  readonly openRisks: readonly number[];
}

function MobileRisks({ columns, openRisks }: Pick<MobileHistoryProps, "columns" | "openRisks">) {
  const t = useTranslations("headDashboard");
  return (
    <details className="min-w-0">
      <summary className="min-h-11 cursor-pointer font-semibold text-sm">
        {t("trends.openRisks")}
      </summary>
      <ul className="space-y-2">
        {columns.map((column) =>
          column.kind === "gap" ? (
            <li key={column.key}>{t("trends.noReports")}</li>
          ) : (
            <li key={column.period.periodEnd}>
              <PeriodReportLink {...column.period} />: {openRisks[column.index] ?? 0}
            </li>
          ),
        )}
      </ul>
    </details>
  );
}

function ProductList({ rows, columns, latestIndex }: Omit<MobileHistoryProps, "openRisks">) {
  return (
    <ul>
      {rows.map((row) => (
        <ProductCard key={row.projectId} row={row} columns={columns} latestIndex={latestIndex} />
      ))}
    </ul>
  );
}

export function MobileHistory({
  rows,
  columns,
  latestIndex,
  openRisks,
}: MobileHistoryProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const grouped = groupHistoryRows(rows, latestIndex);
  return (
    <div className="min-w-0" data-testid="mobile-status-history">
      <ProductList rows={grouped.attention} columns={columns} latestIndex={latestIndex} />
      {grouped.unchanged.length > 0 && (
        <HistoryDisclosure
          label={t("trends.unchangedProducts", { count: grouped.unchanged.length })}
        >
          <ProductList rows={grouped.unchanged} columns={columns} latestIndex={latestIndex} />
        </HistoryDisclosure>
      )}
      <MobileRisks columns={columns} openRisks={openRisks} />
    </div>
  );
}
