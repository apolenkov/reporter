import type { AnalyticsPeriod, LeadVelocityOutput } from "@weeklyreport/shared";

interface TableSeries {
  readonly dataKey: string;
  readonly name: string;
}

export type LeadSubmissionPoint = Pick<AnalyticsPeriod, "periodStart" | "periodEnd" | "reportId"> &
  Readonly<Record<string, number | string>>;

function hasSubmissionOmission(data: readonly LeadSubmissionPoint[], leadId: string): boolean {
  return data.some((row) => Number(row[leadId] ?? 0) <= 0);
}

// Reporters who missed a submission stay visible first; inside each group the
// original lead order is kept.
function orderSeriesWithOmissionsFirst(
  series: readonly TableSeries[],
  data: readonly LeadSubmissionPoint[],
): TableSeries[] {
  return series.toSorted(
    (a, b) =>
      Number(hasSubmissionOmission(data, b.dataKey)) -
      Number(hasSubmissionOmission(data, a.dataKey)),
  );
}

export function countSubmittedLeads(
  period: Readonly<Record<string, number | string>>,
  series: readonly TableSeries[],
): number {
  return series.filter((lead) => Number(period[lead.dataKey] ?? 0) > 0).length;
}

export function buildLeadSubmissionsTableData(rows: LeadVelocityOutput): {
  readonly data: readonly LeadSubmissionPoint[];
  readonly series: readonly TableSeries[];
} {
  const leadIds = Array.from(new Set(rows.flatMap((row) => row.leads.map((lead) => lead.leadId))));
  const leadNameById = new Map(
    rows.flatMap((row) => row.leads.map((lead) => [lead.leadId, lead.leadName] as const)),
  );
  const series = leadIds.map((id) => ({
    dataKey: id,
    name: leadNameById.get(id) ?? id,
  }));
  const data = rows.map((row): LeadSubmissionPoint => {
    const submissionsByLead = new Map(
      row.leads.map((lead) => [lead.leadId, lead.submittedSections] as const),
    );
    return {
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      reportId: row.reportId,
      ...Object.fromEntries(leadIds.map((id) => [id, submissionsByLead.get(id) ?? 0])),
    };
  });

  return { data, series: orderSeriesWithOmissionsFirst(series, data) };
}
