"use client";

import type { LeadVelocityOutput } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../shared/lib/format/format-date";
import {
  AnalyticsTable,
  ColumnHeader,
  DataCell,
  StickyColumnHeader,
  StickyRowHeader,
} from "./analytics-table";
import { buildLeadSubmissionsTableData } from "./analytics-table-data";

export function LeadSubmissionsTable({
  rows,
  headingId,
}: {
  readonly rows: LeadVelocityOutput;
  readonly headingId: string;
}): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("trends.noSubmissions")}</p>;
  }

  const { data, series } = buildLeadSubmissionsTableData(rows);
  const displayData = data.toReversed();

  return (
    <AnalyticsTable
      headingId={headingId}
      caption={t("trends.submissionsTitle")}
      dataColumns={displayData.length}
      showScrollHint={rows.length > 1}
    >
      <thead>
        <tr>
          <StickyColumnHeader>{t("trends.reporter")}</StickyColumnHeader>
          {displayData.map((point) => (
            <ColumnHeader key={point.periodEnd}>
              {formatPeriodRangeWithYear(point.periodStart, point.periodEnd, locale)}
            </ColumnHeader>
          ))}
        </tr>
      </thead>
      <tbody>
        {series.map((lead) => (
          <tr key={lead.dataKey}>
            <StickyRowHeader>{lead.name}</StickyRowHeader>
            {displayData.map((point) => {
              const submitted = Number(point[lead.dataKey] ?? 0) > 0;
              return (
                <DataCell
                  key={point.periodEnd}
                  className={`whitespace-nowrap ${submitted ? "" : "text-muted-foreground"}`}
                >
                  {submitted ? (
                    <>
                      <span aria-hidden="true">✓</span> {t("trends.submitted")}
                    </>
                  ) : (
                    t("trends.missing")
                  )}
                </DataCell>
              );
            })}
          </tr>
        ))}
      </tbody>
    </AnalyticsTable>
  );
}
