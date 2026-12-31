import type { JSX } from "react";

import type {
  MapWeeklyReportResult,
  WeeklyProductReport,
} from "../../../../features/report-sections";
import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { figureScopeText } from "../../../../shared/lib/format/figure-scope";
import { compareByReportSeverityThenName } from "../../../../shared/lib/status/status-order";
import type { PrintActivityReport } from "../print-activity-projection";
import { PrintActivitySection } from "../print-activity-section";
import { PrintPortfolioTable } from "../print-portfolio-table";
import { PrintProductSection } from "../print-product-section";
import {
  BORDER_LIGHT,
  printStatusColor,
  TEXT_SECONDARY,
  TEXT_TERTIARY,
} from "./print-report-theme";

function PrintReportTitle({ title }: { readonly title: string }) {
  return (
    <h1
      style={{
        margin: "0 0 4px",
        fontSize: "20px",
        fontWeight: 600,
        color: printStatusColor("on-track"),
        letterSpacing: "-0.16px",
      }}
    >
      {title}
    </h1>
  );
}

// A blank organization name counts as none.
function headerTitle(organizationName: string | undefined, locale: AppLocale): string {
  const name = organizationName?.trim();
  if (name !== undefined && name !== "") return name;
  return createTranslatorFor(locale, "sitePrint")("headerTitle");
}

export function PrintReportHeader({
  periodLabel,
  submissionSummary,
  organizationName,
  locale = "en",
}: {
  readonly periodLabel: string;
  readonly submissionSummary: string;
  readonly organizationName?: string | undefined;
  readonly locale?: AppLocale;
}): JSX.Element {
  const title = headerTitle(organizationName, locale);
  return (
    <header
      style={{
        textAlign: "center",
        marginBottom: "20px",
        paddingBottom: "12px",
        borderBottom: `3px solid ${printStatusColor("on-track")}`,
      }}
    >
      <PrintReportTitle title={title} />
      <p style={{ margin: 0, fontSize: "13px", color: TEXT_SECONDARY }}>
        {periodLabel} &middot; {submissionSummary}
      </p>
    </header>
  );
}

interface PrintViewSectionProps {
  readonly view: MapWeeklyReportResult;
  readonly locale?: AppLocale;
}

export type PrintObjectReport = WeeklyProductReport | PrintActivityReport;

const OBJECT_HEADING_STYLE = {
  margin: "0 0 12px",
  fontSize: "15px",
  fontWeight: 600,
  color: printStatusColor("on-track"),
};

export function PrintObjectReports({
  reports,
  locale = "en",
}: {
  readonly reports: readonly PrintObjectReport[];
  readonly locale?: AppLocale;
}): JSX.Element | null {
  if (reports.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <>
      {reports.some((report) => "authorIds" in report) && <div className="page-break-before" />}
      <section>
        <h2 className="print-section-heading" style={OBJECT_HEADING_STYLE}>
          {t("objectReports")}
        </h2>
        {reports.map((report) =>
          "authorIds" in report ? (
            <PrintProductSection key={`project-${report.id}`} report={report} locale={locale} />
          ) : (
            <PrintActivitySection key={`activity-${report.id}`} report={report} locale={locale} />
          ),
        )}
      </section>
    </>
  );
}

function activityRow(report: PrintActivityReport) {
  return {
    id: `activity-${report.id}`,
    name: report.name,
    status: report.status,
    leads: report.contributors.map(({ name }) => name).join(" · "),
    currentWeekCount: report.currentWeek.length,
    nextWeekCount: report.nextWeek.length,
    riskCount: report.risks.length,
  };
}

const PORTFOLIO_HEADING_STYLE = {
  margin: "0 0 8px",
  fontSize: "15px",
  fontWeight: 600,
  color: printStatusColor("on-track"),
};

interface PrintPortfolioOverviewProps extends PrintViewSectionProps {
  readonly activities?: readonly PrintActivityReport[];
  readonly includesDrafts: boolean;
}

export function PrintPortfolioOverview({
  view,
  activities = [],
  includesDrafts,
  locale = "en",
}: PrintPortfolioOverviewProps): JSX.Element {
  const t = createTranslatorFor(locale, "sitePrint");
  const tc = createTranslatorFor(locale, "common");
  const rows = [...view.portfolio, ...activities.map(activityRow)].toSorted(
    compareByReportSeverityThenName,
  );
  return (
    <section style={{ marginBottom: "20px" }}>
      <h2 className="print-section-heading" style={PORTFOLIO_HEADING_STYLE}>
        {t("portfolioOverview")}
      </h2>
      <p
        className="print-table-caption first-letter:uppercase"
        style={{ margin: "0 0 8px", fontSize: "11px", color: TEXT_SECONDARY }}
      >
        {figureScopeText(includesDrafts, tc)}
      </p>
      <PrintPortfolioTable products={rows} locale={locale} />
    </section>
  );
}

export function PrintReportFooter({
  generatedAt,
  locale = "en",
}: {
  readonly generatedAt: string;
  readonly locale?: AppLocale;
}): JSX.Element {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <footer
      style={{
        marginTop: "24px",
        paddingTop: "8px",
        borderTop: BORDER_LIGHT,
        textAlign: "center",
        fontSize: "10px",
        color: TEXT_TERTIARY,
      }}
    >
      {t("footer", { generatedAt })}
    </footer>
  );
}
