"use client";

import type { LeadVelocityOutput } from "@weeklyreport/shared";
import { TriangleAlert } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  buildTrendsDisplayColumns,
  type TrendsDisplayColumn,
} from "../model/periods/trends-columns";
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
import {
  buildLeadSubmissionsTableData,
  countSubmittedLeads,
  type LeadSubmissionPoint,
} from "./analytics-table-data";
import { PeriodReportLink } from "./trends/trends-links";

function SubmissionCell({ submitted }: { readonly submitted: boolean }): JSX.Element {
  const t = useTranslations("headDashboard");
  if (submitted) {
    return (
      <DataCell className={STATUS_CELL_CLASS}>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <span aria-hidden="true">✓</span> {t("trends.submitted")}
        </span>
      </DataCell>
    );
  }
  return (
    <DataCell>
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--color-status-at-risk-fg)]">
        <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
        {t("trends.missing")}
      </span>
    </DataCell>
  );
}

function SubmissionsTotalsRow({
  columns,
  series,
}: {
  readonly columns: readonly TrendsDisplayColumn<LeadSubmissionPoint>[];
  readonly series: ReturnType<typeof buildLeadSubmissionsTableData>["series"];
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <tfoot>
      <tr className="border-t">
        <StickyRowHeader>{t("trends.submissionsTotalRow")}</StickyRowHeader>
        {columns.map((column) =>
          column.kind === "gap" ? (
            <GapCell key={column.key} />
          ) : (
            <DataCell key={column.period.periodEnd} className="hyphens-auto break-words">
              {t("trends.submissionsTotal", {
                submitted: countSubmittedLeads(column.period, series),
                total: series.length,
              })}
            </DataCell>
          ),
        )}
      </tr>
    </tfoot>
  );
}

export function LeadSubmissionsTable({
  rows,
  headingId,
  today,
}: {
  readonly rows: LeadVelocityOutput;
  readonly headingId: string;
  readonly today?: string;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("trends.noSubmissions")}</p>;
  }

  const { data, series } = buildLeadSubmissionsTableData(rows);
  const displayColumns = buildTrendsDisplayColumns(data, today);
  const columnKinds = displayColumns.map((column): AnalyticsColumnKind =>
    column.kind === "gap" ? "gap" : "data",
  );

  return (
    <AnalyticsTable
      headingId={headingId}
      caption={t("trends.submissionsTitle")}
      columns={columnKinds}
      showScrollHint={rows.length > 1}
    >
      <thead>
        <tr>
          <StickyColumnHeader>{t("trends.reporter")}</StickyColumnHeader>
          {displayColumns.map((column) =>
            column.kind === "gap" ? (
              <GapColumnHeader key={column.key} />
            ) : (
              <ColumnHeader key={column.period.periodEnd}>
                <PeriodReportLink
                  periodStart={column.period.periodStart}
                  periodEnd={column.period.periodEnd}
                  reportId={column.period.reportId}
                />
              </ColumnHeader>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {series.map((lead) => (
          <tr key={lead.dataKey}>
            <StickyRowHeader>{lead.name}</StickyRowHeader>
            {displayColumns.map((column) =>
              column.kind === "gap" ? (
                <GapCell key={column.key} />
              ) : (
                <SubmissionCell
                  key={column.period.periodEnd}
                  submitted={Number(column.period[lead.dataKey] ?? 0) > 0}
                />
              ),
            )}
          </tr>
        ))}
      </tbody>
      <SubmissionsTotalsRow columns={displayColumns} series={series} />
    </AnalyticsTable>
  );
}
