import type { CompiledHistoryEntry, WeeklyReportGetResponse } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import type { ReportPeriod } from "../../report-sections";
import { toNavigationPeriod } from "../../report-sections";

function toHistoryPeriods(
  entries: readonly CompiledHistoryEntry[],
  locale: AppLocale,
): readonly ReportPeriod[] {
  return entries.map((entry) =>
    toNavigationPeriod({
      id: entry.reportId,
      periodStart: entry.periodStart,
      periodEnd: entry.periodEnd,
      archived: entry.archived,
      isCurrent: false,
      locale,
    }),
  );
}

function toDisplayedPeriod(
  displayed: WeeklyReportGetResponse | undefined,
  reportId: string,
  locale: AppLocale,
): ReportPeriod | undefined {
  if (!displayed || displayed.status === "no-period") return undefined;
  return toNavigationPeriod({
    id: reportId,
    periodStart: displayed.periodStart,
    periodEnd: displayed.periodEnd,
    archived: displayed.archived,
    isCurrent: false,
    periodState: displayed.periodState,
    locale,
  });
}

// Which period the route addresses and in which language to label it.
export interface ViewerPeriodsContext {
  readonly reportId: string;
  readonly locale?: AppLocale;
}

// Prepend the displayed period when the archive toggle hides it from
// compiledHistory, then keep the combined list newest-first: the period
// navigator treats index order as chronology for Prev/Next.
export function deriveViewerPeriods(
  historyEntries: readonly CompiledHistoryEntry[] | undefined,
  displayed: WeeklyReportGetResponse | undefined,
  { reportId, locale = "en" }: ViewerPeriodsContext,
): readonly ReportPeriod[] {
  const historyPeriods = toHistoryPeriods(historyEntries ?? [], locale);
  const listed = historyPeriods.some((period) => period.id === reportId);
  const missing = listed ? undefined : toDisplayedPeriod(displayed, reportId, locale);
  const combined = missing === undefined ? historyPeriods : [missing, ...historyPeriods];
  return [...combined].sort(
    (left, right) => right.periodStart.getTime() - left.periodStart.getTime(),
  );
}
