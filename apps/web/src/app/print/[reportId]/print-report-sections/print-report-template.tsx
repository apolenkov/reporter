import { formatOrganizationMomentWithYear, type WeeklyReportReadModel } from "@weeklyreport/shared";
import type { JSX } from "react";

import { mapWeeklyReport } from "../../../../features/report-sections/model/weekly-report-groupers/weekly-report";
import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../../shared/lib/format/format-date";
import { compareByReportSeverityThenName } from "../../../../shared/lib/status/status-order";
import { buildPrintActivityReports } from "../print-activity-projection";
import { PrintExecutiveSummary, PrintRecordOmissionNotice } from "../print-executive-summary";
import {
  type PrintObjectReport,
  PrintObjectReports,
  PrintPortfolioOverview,
  PrintReportFooter,
  PrintReportHeader,
} from "./print-report-sections";
import { PRINT_STATE, SHELL_STYLE } from "./print-report-shell";
import { PrintReportStyles } from "./print-report-styles";

interface PrintReportTemplateProps {
  readonly data: WeeklyReportReadModel;
  readonly organizationName?: string | undefined;
  readonly locale?: AppLocale;
}

function formatPrintPeriodLabel(
  data: Partial<Pick<WeeklyReportReadModel, "periodStart" | "periodEnd" | "weekLabel">>,
  fallback: { readonly weekLabel: string; readonly dateRange: string },
  locale: AppLocale,
): string {
  if (data.periodStart !== undefined && data.periodEnd !== undefined) {
    return joinPeriodLabel(
      data.weekLabel ?? formatWeekLabel(data.periodStart, locale),
      formatPeriodRangeWithYear(data.periodStart, data.periodEnd, locale),
      locale,
    );
  }
  return joinPeriodLabel(fallback.weekLabel, fallback.dateRange, locale);
}

function PrintSummary({
  data,
  view,
  summaryReports,
  locale,
}: {
  readonly data: WeeklyReportReadModel;
  readonly view: ReturnType<typeof mapWeeklyReport>;
  readonly summaryReports: readonly PrintObjectReport[];
  readonly locale: AppLocale;
}) {
  const blockedCount = summaryReports.filter((report) => report.status === "blocked").length;
  const atRiskCount = summaryReports.filter((report) => report.status === "at-risk").length;
  const decisionCount = summaryReports.reduce((sum, report) => sum + report.decisions.length, 0);
  const includesDrafts = data.leadSections.some((section) => section.status !== "submitted");
  return (
    <PrintExecutiveSummary
      submitted={view.submissionCount}
      total={view.totalLeads}
      blockedCount={blockedCount}
      atRiskCount={atRiskCount}
      decisionCount={decisionCount}
      includesDrafts={includesDrafts}
      locale={locale}
    />
  );
}

function PrintHeading({
  view,
  data,
  organizationName,
  locale,
}: {
  readonly view: ReturnType<typeof mapWeeklyReport>;
  readonly data: WeeklyReportReadModel;
  readonly organizationName: string | undefined;
  readonly locale: AppLocale;
}) {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <PrintReportHeader
      periodLabel={formatPrintPeriodLabel(data, view.period, locale)}
      submissionSummary={t("submissionSummary", {
        submitted: view.submissionCount,
        total: view.totalLeads,
      })}
      organizationName={organizationName}
      locale={locale}
    />
  );
}

function PrintGeneratedFooter({
  timeZone,
  locale,
}: {
  readonly timeZone: string;
  readonly locale: AppLocale;
}) {
  return (
    <PrintReportFooter
      generatedAt={formatOrganizationMomentWithYear(new Date(), timeZone, { locale })}
      locale={locale}
    />
  );
}

const MAIN_STYLE = { ...SHELL_STYLE, lineHeight: "1.5", letterSpacing: "-0.01em" };

function collectPrintObjects(
  data: WeeklyReportReadModel,
  view: ReturnType<typeof mapWeeklyReport>,
  locale: AppLocale,
) {
  const productIds = new Set(view.products.map((product) => product.id));
  const activities = buildPrintActivityReports(data.leadSections, locale).filter(
    (activity) => !productIds.has(activity.id),
  );
  const reports = [...view.products, ...activities].toSorted(compareByReportSeverityThenName);
  return { activities, reports };
}

// Server-rendered by design: the renderer's ready contract
// (data-print-state="ready" + loaded fonts) is satisfied from SSR markup, so
// PDF conversion never depends on client hydration in the embedded browser.
export function PrintReportTemplate({
  data,
  organizationName,
  locale = "en",
}: PrintReportTemplateProps): JSX.Element {
  const view = mapWeeklyReport(data, locale);
  const { activities, reports } = collectPrintObjects(data, view, locale);
  const includesDrafts = data.leadSections.some((section) => section.status !== "submitted");
  const overview = { view, activities, includesDrafts, locale };
  return (
    <>
      <PrintReportStyles />
      <main id="main-content" tabIndex={-1} data-print-state={PRINT_STATE.ready} style={MAIN_STYLE}>
        <PrintHeading view={view} data={data} organizationName={organizationName} locale={locale} />
        <PrintSummary data={data} view={view} summaryReports={reports} locale={locale} />
        <PrintRecordOmissionNotice summary={data.recordOmissions} locale={locale} />
        <PrintPortfolioOverview {...overview} />
        <PrintObjectReports reports={reports} locale={locale} />
        <PrintGeneratedFooter timeZone={data.organizationTimeZone ?? "UTC"} locale={locale} />
      </main>
    </>
  );
}
