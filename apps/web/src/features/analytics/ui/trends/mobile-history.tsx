"use client";

import {
  type AnalyticsPeriod,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import { type JSX, type ReactNode, useState, useSyncExternalStore } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRange } from "../../../../shared/lib/format/format-date";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { SlideStatusBadge } from "../../../../shared/ui/feedback/slide-status-badge";
import { groupHistoryRows } from "../../model/periods/trends-changes";
import type { TrendsDisplayColumn } from "../../model/periods/trends-columns";
import { StatusChange, useUnchangedLabel } from "./trends-changes-block";
import { CompactWeekLink, PeriodReportLink, StatusReportLink } from "./trends-links";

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

export function useMobileHistory(): boolean | undefined {
  // CSS selects the first paint. After hydration keep only the active layout mounted.
  return useSyncExternalStore<boolean | undefined>(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW).matches,
    () => undefined,
  );
}

function recentPeriods(columns: Columns) {
  return columns.filter((column) => column.kind === "period").slice(0, VISIBLE_PERIODS);
}

function ChangeLine({ row, index }: { readonly row: HistoryRow; readonly index: number }) {
  const t = useTranslations("headDashboard");
  const previous = trafficLightToCanonical(row.statuses[index - 1]);
  const current = trafficLightToCanonical(row.statuses[index]);
  const risks = row.newRiskCounts[index] ?? 0;
  return (
    <>
      {index > 0 && <StatusChange previous={previous} current={current} />}
      {risks > 0 && (
        <span className="text-compact text-muted-foreground">
          {t("trends.newRisksCount", { count: risks })}
        </span>
      )}
    </>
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
      className="mt-2"
      onToggle={(event) => {
        setExpanded(event.currentTarget.open);
      }}
    >
      <summary className="min-h-(--touch-target-min) cursor-pointer text-sm font-semibold text-primary">
        {label}
      </summary>
      {expanded && children}
    </details>
  );
}

type PeriodColumn = Extract<TrendsDisplayColumn<AnalyticsPeriod>, { kind: "period" }>;

function CurrentWeek({ row, column }: { readonly row: HistoryRow; readonly column: PeriodColumn }) {
  const locale = useAppLocale();
  const status = trafficLightToCanonical(row.statuses[column.index]);
  return (
    <CompactWeekLink
      projectName={row.projectName}
      {...column.period}
      status={status}
      className="flex min-w-0 flex-col justify-center items-start"
    >
      <div className="flex w-full min-w-0 flex-wrap items-baseline gap-x-1">
        <h3 className="min-w-0 max-w-full break-words text-sm font-semibold leading-tight">
          {row.projectName}
        </h3>
        <ChangeLine row={row} index={column.index} />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
        <SlideStatusBadge status={status} labelVariant="screen" />
        <span className="text-compact">
          {formatPeriodRange(column.period.periodStart, column.period.periodEnd, locale)}
        </span>
      </div>
    </CompactWeekLink>
  );
}

function PastWeek({ row, column }: { readonly row: HistoryRow; readonly column: PeriodColumn }) {
  const locale = useAppLocale();
  const status = trafficLightToCanonical(row.statuses[column.index]);
  const date = formatPeriodRange(column.period.periodStart, column.period.periodEnd, locale);
  return (
    <CompactWeekLink
      projectName={row.projectName}
      {...column.period}
      status={status}
      className="inline-flex min-w-0 items-center text-compact leading-tight"
    >
      <span className="@min-[18rem]:whitespace-pre-line">{`${statusLabel(status, "screen", locale)}\n${date}`}</span>
    </CompactWeekLink>
  );
}

interface AllWeeksButtonProps {
  readonly expanded: boolean;
  readonly projectName: string;
  readonly hasEarlier: boolean;
  readonly onToggle: () => void;
}

function AllWeeksButton({ projectName, hasEarlier, expanded, onToggle }: AllWeeksButtonProps) {
  const t = useTranslations("headDashboard");
  return (
    <div className="grid items-center leading-tight">
      {hasEarlier && (
        <span className="pointer-events-none col-start-1 row-start-1 pb-[1lh] text-muted-foreground">
          {t("trends.earlier")}
        </span>
      )}
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={`${t("trends.allWeeks")}: ${projectName}`}
        className={`col-start-1 row-start-1 min-h-(--touch-target-min) min-w-(--touch-target-min) whitespace-nowrap rounded-sm text-left font-semibold leading-tight text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring ${hasEarlier ? "pt-[1lh]" : ""}`}
        onClick={onToggle}
      >
        {t("trends.allWeeks")}
      </button>
    </div>
  );
}

function EarlierWeeks({ row, columns }: { readonly row: HistoryRow; readonly columns: Columns }) {
  const [expanded, setExpanded] = useState(false);
  const earlier = recentPeriods(columns).slice(1).toReversed();
  if (earlier.length === 0 && !columns.some((column) => column.kind === "gap")) return null;
  return (
    <>
      <div className="grid min-w-0 items-center gap-x-2 text-compact @min-[18rem]:grid-cols-[auto_1fr_1fr]">
        <AllWeeksButton
          projectName={row.projectName}
          hasEarlier={earlier.length > 0}
          expanded={expanded}
          onToggle={() => {
            setExpanded((value) => !value);
          }}
        />
        {earlier.map((column) => (
          <PastWeek key={column.period.periodEnd} row={row} column={column} />
        ))}
      </div>
      {expanded && <StatusWeeks row={row} columns={columns} />}
    </>
  );
}

function ProductCard({ row, columns }: { readonly row: HistoryRow; readonly columns: Columns }) {
  const current = recentPeriods(columns)[0];
  if (current === undefined) return null;
  return (
    <li aria-label={row.projectName} className="min-w-0 border-b border-border">
      <CurrentWeek row={row} column={current} />
      <EarlierWeeks row={row} columns={columns} />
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

function ProductList({ rows, columns }: Pick<MobileHistoryProps, "rows" | "columns">) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <ProductCard key={row.projectId} row={row} columns={columns} />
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
  const unchangedLabel = useUnchangedLabel(grouped.unchanged, latestIndex);
  return (
    <div
      className="@container min-w-0 [@media(width>48rem)]:hidden"
      data-testid="mobile-status-history"
    >
      <ProductList rows={grouped.attention} columns={columns} />
      {grouped.unchanged.length > 0 && (
        <HistoryDisclosure label={unchangedLabel}>
          <ProductList rows={grouped.unchanged} columns={columns} />
        </HistoryDisclosure>
      )}
      {grouped.noStatus.length > 0 && (
        <HistoryDisclosure label={t("trends.noStatusProducts", { count: grouped.noStatus.length })}>
          <ProductList rows={grouped.noStatus} columns={columns} />
        </HistoryDisclosure>
      )}
      <MobileRisks columns={columns} openRisks={openRisks} />
    </div>
  );
}
