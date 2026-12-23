import type { CompiledHistoryResult } from "@weeklyreport/shared";

export interface ReportPublication {
  readonly publishedAt: Date;
  readonly publishedByName?: string | undefined;
  // The organization clock the date is shown on.
  readonly timeZone: string;
}

// The report read model carries no publication metadata; compiled history does,
// so the shell lifts the matching entry into the report header.
export function findReportPublication(
  history: Pick<CompiledHistoryResult, "entries" | "organizationTimeZone"> | undefined,
  reportId: string | undefined,
): ReportPublication | undefined {
  const entry = history?.entries.find((row) => row.reportId === reportId);
  if (!history || !entry?.publishedAt) return undefined;
  const publishedByName = entry.publishedByName?.trim();
  return {
    publishedAt: entry.publishedAt,
    timeZone: history.organizationTimeZone,
    ...(publishedByName ? { publishedByName } : {}),
  };
}
