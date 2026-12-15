import type { MyHistoryEntry } from "@weeklyreport/shared";

import { formatPeriodRangeWithYear, isoWeekNumber } from "../../../shared/lib/format/format-date";

export interface LeadSlidePeriodOption {
  readonly reportId: string;
  readonly sectionId: string;
  readonly label: string;
  readonly weekLabel: string;
  readonly dateRange: string;
  readonly periodStart: Date;
  readonly archived: boolean;
  readonly current: boolean;
  readonly submitted: boolean;
}

function periodSuffix(current: boolean, archived: boolean): string {
  if (current) return " (Current)";
  if (archived) return " (Archived)";
  return "";
}

export function buildLeadSlidePeriodOptions(
  history: readonly MyHistoryEntry[],
  activeReportId: string | null,
): LeadSlidePeriodOption[] {
  return [...history]
    .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
    .map((entry) => {
      const periodLabel = `Period ${isoWeekNumber(entry.periodStart)}`;
      const dateRange = formatPeriodRangeWithYear(entry.periodStart, entry.periodEnd);
      const current = activeReportId !== null && entry.reportId === activeReportId;
      const archived = entry.archived ?? false;
      const suffix = periodSuffix(current, archived);

      return {
        reportId: entry.reportId,
        sectionId: entry.sectionId,
        label: `${periodLabel} - ${dateRange}${suffix}`,
        weekLabel: periodLabel,
        dateRange,
        periodStart: entry.periodStart,
        archived,
        current,
        submitted: entry.sectionStatus === "submitted",
      };
    });
}

// Empty sentinel disables slide queries when history has no report.
const NO_LEAD_SLIDE_REPORT_ID = "";

export function resolveLeadSlideReportId({
  options,
  requestedReportId,
  activeReportId,
}: {
  readonly options: readonly LeadSlidePeriodOption[];
  readonly requestedReportId: string | null;
  readonly activeReportId: string | null;
}): string {
  // A deep-linked report may be older than the bounded selector page. The
  // scoped by-period query is the authority for access and availability; do
  // not silently replace an explicit URL with the active report.
  if (requestedReportId) {
    return requestedReportId;
  }

  // An archived active report must not outrank the newest non-archived one;
  // the fallback below already prefers non-archived options.
  if (
    activeReportId &&
    options.some((option) => option.reportId === activeReportId && !option.archived)
  ) {
    return activeReportId;
  }

  return (
    options.find((option) => !option.archived)?.reportId ??
    options.at(0)?.reportId ??
    NO_LEAD_SLIDE_REPORT_ID
  );
}
