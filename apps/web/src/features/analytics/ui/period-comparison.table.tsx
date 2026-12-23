"use client";

import type { PeriodComparisonOutput } from "@weeklyreport/shared";
import { trafficLightToCanonical } from "@weeklyreport/shared";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";
import { compareBySeverityThenName } from "../../../shared/lib/status/status-order";
import { SlideStatusBadge } from "../../../shared/ui/feedback/slide-status-badge";
import { AnalyticsOmissionNotes } from "./analytics-omission-notes";
import {
  AnalyticsTable,
  ColumnHeader,
  DataCell,
  STATUS_CELL_CLASS,
  StickyColumnHeader,
  StickyRowHeader,
} from "./analytics-table";

function deltaClass(delta: number): string {
  if (delta > 0) return "text-[var(--color-destructive)]";
  if (delta < 0) return "text-[var(--color-brand-accent)]";
  return "";
}

function riskDeltaText(delta: number): string {
  return delta > 0 ? `+${String(delta)}` : String(delta);
}

type ComparisonRow = PeriodComparisonOutput["rows"][number];

function ComparisonRows({ rows }: { readonly rows: readonly ComparisonRow[] }) {
  return rows.map((r) => (
    <tr key={r.projectId}>
      <StickyRowHeader>{r.projectName}</StickyRowHeader>
      <DataCell className={STATUS_CELL_CLASS}>
        <SlideStatusBadge status={trafficLightToCanonical(r.statusB)} labelVariant="screen" />
      </DataCell>
      <DataCell className={STATUS_CELL_CLASS}>
        <SlideStatusBadge status={trafficLightToCanonical(r.statusA)} labelVariant="screen" />
      </DataCell>
      <DataCell numeric>{r.riskCountB}</DataCell>
      <DataCell numeric>{r.riskCountA}</DataCell>
      <DataCell numeric className={deltaClass(r.riskDelta)}>
        {riskDeltaText(r.riskDelta)}
      </DataCell>
    </tr>
  ));
}

// Identical periods repeat the traffic-light history above, so the table stays
// folded until someone asks for it.
function UnchangedFold({ children }: { readonly children: ReactNode }) {
  const t = useTranslations("headDashboard");
  return (
    <details className="group">
      <summary className="flex min-h-[var(--touch-target-min)] cursor-pointer items-center gap-1 text-sm font-medium text-[var(--color-primary)]">
        <ChevronRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
        {t("trends.comparisonUnchanged")}
      </summary>
      {children}
    </details>
  );
}

export function PeriodComparisonTable({
  rows,
  periodA,
  periodB,
  headingId,
}: PeriodComparisonOutput & {
  readonly headingId: string;
}): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  if (rows.length === 0) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{t("trends.noComparison")}</p>
        <AnalyticsOmissionNotes periods={[periodB, periodA]} />
      </>
    );
  }

  const sortedRows = rows
    .map((row) => ({
      row,
      status: trafficLightToCanonical(row.statusB),
      name: row.projectName,
    }))
    .toSorted(compareBySeverityThenName)
    .map(({ row }) => row);
  const unchanged = rows.every((row) => row.statusA === row.statusB && row.riskDelta === 0);

  const table = (
    <AnalyticsTable
      headingId={headingId}
      caption={t("trends.comparisonCaption")}
      columns={["data", "data", "data", "data", "data"]}
      showScrollHint
    >
      <thead>
        <tr>
          <StickyColumnHeader>{t("trends.colProject")}</StickyColumnHeader>
          <ColumnHeader>{t("trends.colLatestStatus")}</ColumnHeader>
          <ColumnHeader>{t("trends.colPreviousStatus")}</ColumnHeader>
          <ColumnHeader numeric>{t("trends.colLatestRisks")}</ColumnHeader>
          <ColumnHeader numeric>{t("trends.colPreviousRisks")}</ColumnHeader>
          <ColumnHeader numeric>{t("trends.colRiskChange")}</ColumnHeader>
        </tr>
      </thead>
      <tbody>
        <ComparisonRows rows={sortedRows} />
      </tbody>
    </AnalyticsTable>
  );

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">
        {t("trends.comparisonSummary", {
          latest: formatPeriodRangeWithYear(periodB?.periodStart, periodB?.periodEnd, locale),
          previous: formatPeriodRangeWithYear(periodA?.periodStart, periodA?.periodEnd, locale),
        })}
      </p>
      {unchanged ? <UnchangedFold>{table}</UnchangedFold> : table}
      <AnalyticsOmissionNotes periods={[periodB, periodA]} />
    </>
  );
}
