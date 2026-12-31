import {
  formatOrganizationMomentWithYear,
  hasVisibleText,
  type WeeklyReportReadModel,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import type {
  WeeklyPortfolioProduct,
  WeeklyProductReport,
} from "../../../../features/report-sections";
import { mapWeeklyReport } from "../../../../features/report-sections/model/weekly-report-groupers/weekly-report";
import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../../shared/lib/format/format-date";
import { compareByReportSeverityThenName } from "../../../../shared/lib/status/status-order";
import { buildPrintActivityReports, type PrintActivityReport } from "../print-activity-projection";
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

function mergeById<T extends { readonly id: string }>(
  base: readonly T[],
  extra: readonly T[],
): T[] {
  const seen = new Set(base.map((row) => row.id));
  return [...base, ...extra.filter((row) => !seen.has(row.id))];
}

function mergeWeeklyNote(
  existing: string | undefined,
  presentations: PrintActivityReport["presentations"],
): string | undefined {
  const parts = [existing, ...presentations.map((p) => p.note)]
    .map((text) => (typeof text === "string" && hasVisibleText(text) ? text.trim() : ""))
    .filter((text) => text !== "");
  const unique = [...new Set(parts)];
  return unique.length > 0 ? unique.join(" · ") : undefined;
}

function mergeProductWithActivity(
  product: WeeklyProductReport,
  activity: PrintActivityReport,
): WeeklyProductReport {
  const weeklyNote = mergeWeeklyNote(product.weeklyNote, activity.presentations);
  return {
    ...product,
    ...(weeklyNote ? { weeklyNote } : {}),
    currentWeek: mergeById(product.currentWeek, activity.currentWeek),
    nextWeek: mergeById(product.nextWeek, activity.nextWeek),
    risks: mergeById(product.risks, activity.risks),
    decisions: mergeById(product.decisions, activity.decisions),
  };
}

function syncPortfolioRow(
  row: WeeklyPortfolioProduct,
  merged: WeeklyProductReport,
): WeeklyPortfolioProduct {
  return {
    ...row,
    currentWeekCount: merged.currentWeek.length,
    nextWeekCount: merged.nextWeek.length,
    riskCount: merged.risks.length,
  };
}

function collectPrintObjects(
  data: WeeklyReportReadModel,
  view: ReturnType<typeof mapWeeklyReport>,
  locale: AppLocale,
) {
  const productById = new Map(view.products.map((product) => [product.id, product]));
  const standalone: PrintActivityReport[] = [];
  for (const activity of buildPrintActivityReports(data.leadSections, locale)) {
    const existing = productById.get(activity.id);
    if (existing) productById.set(activity.id, mergeProductWithActivity(existing, activity));
    else standalone.push(activity);
  }
  const products = [...productById.values()];
  const portfolio = view.portfolio.map((row) => {
    const merged = productById.get(row.id);
    return merged ? syncPortfolioRow(row, merged) : row;
  });
  const reports = [...products, ...standalone].toSorted(compareByReportSeverityThenName);
  return { activities: standalone, reports, view: { ...view, products, portfolio } };
}

// Server-rendered by design: the renderer's ready contract
// (data-print-state="ready" + loaded fonts) is satisfied from SSR markup, so
// PDF conversion never depends on client hydration in the embedded browser.
export function PrintReportTemplate({
  data,
  organizationName,
  locale = "en",
}: PrintReportTemplateProps): JSX.Element {
  const initialView = mapWeeklyReport(data, locale);
  const { activities, reports, view } = collectPrintObjects(data, initialView, locale);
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
