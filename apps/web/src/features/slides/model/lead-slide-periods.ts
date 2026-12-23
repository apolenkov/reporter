import type { MyHistoryEntry } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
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

function formatPeriodOptionLabel({
  period,
  range,
  current,
  archived,
  locale,
}: {
  readonly period: string;
  readonly range: string;
  readonly current: boolean;
  readonly archived: boolean;
  readonly locale: AppLocale;
}): string {
  const t = createTranslatorFor(locale, "siteSlides");
  if (current) return t("periods.optionCurrent", { period, range });
  if (archived) return t("periods.optionArchived", { period, range });
  return t("periods.optionLabel", { period, range });
}

interface PeriodOptionContext {
  readonly activeReportId: string | null;
  readonly locale: AppLocale;
  readonly t: ReturnType<typeof createTranslatorFor<"siteSlides">>;
}

function toPeriodOption(
  entry: MyHistoryEntry,
  { activeReportId, locale, t }: PeriodOptionContext,
): LeadSlidePeriodOption {
  const periodLabel = t("periods.periodLabel", { week: isoWeekNumber(entry.periodStart) });
  const dateRange = formatPeriodRangeWithYear(entry.periodStart, entry.periodEnd, locale);
  const current = activeReportId !== null && entry.reportId === activeReportId;
  const archived = entry.archived ?? false;

  return {
    reportId: entry.reportId,
    sectionId: entry.sectionId,
    label: formatPeriodOptionLabel({
      period: periodLabel,
      range: dateRange,
      current,
      archived,
      locale,
    }),
    weekLabel: periodLabel,
    dateRange,
    periodStart: entry.periodStart,
    archived,
    current,
    submitted: entry.sectionStatus === "submitted",
  };
}

export function buildLeadSlidePeriodOptions(
  history: readonly MyHistoryEntry[],
  activeReportId: string | null,
  locale: AppLocale = "en",
): LeadSlidePeriodOption[] {
  const context = { activeReportId, locale, t: createTranslatorFor(locale, "siteSlides") };
  return [...history]
    .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
    .map((entry) => toPeriodOption(entry, context));
}

// Empty sentinel disables slide queries when history has no report.
const NO_LEAD_SLIDE_REPORT_ID = "";

function isLiveOption(options: readonly LeadSlidePeriodOption[], reportId: string): boolean {
  return options.some((option) => option.reportId === reportId && !option.archived);
}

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
  if (activeReportId && isLiveOption(options, activeReportId)) {
    return activeReportId;
  }

  return (
    options.find((option) => !option.archived)?.reportId ??
    options.at(0)?.reportId ??
    NO_LEAD_SLIDE_REPORT_ID
  );
}
