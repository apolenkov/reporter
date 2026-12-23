import type { PeriodStatus, ReportSectionReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { ExportPdfButton } from "../../../../pdf-export";
import type {
  LeadOverviewRow,
  WeeklyPortfolioProduct,
  WeeklyProductReport,
} from "../../../../report-sections";
import {
  ActivityStatusStrip,
  buildHeadActivityRecords,
  hasActivityEvents,
  PortfolioOverviewTable,
  reportHasContent,
} from "../../../../report-sections";
import type { ReviewMode, ReviewModel } from "../../../../review";
import { ReviewAcknowledgeBar, ReviewedRow, ReviewVerdictBand } from "../../../../review";
import { SCROLL_INTO_VIEW_DELAY_MS } from "../../product/accordion-tokens";
import { ProductAccordion } from "../../product/product-accordion/product-accordion";
import { ProductNoUpdatesGroup } from "../../report-summary/no-updates-group";
import type { LeadGroup } from "./weekly-report-page-helpers";

function SectionVerdict({
  groupId,
  review,
  reviewModel,
  activitySections,
}: {
  readonly groupId: string;
  readonly review: ReviewModel["context"];
  readonly reviewModel: ReviewModel | undefined;
  readonly activitySections: readonly ReportSectionReadModel[];
}) {
  if (!review || !reviewModel) return null;
  const sections = reviewModel.sections.filter((section) =>
    activitySections.some(
      (row) => row.authorId === groupId && row.reportSectionId === section.reportSectionId,
    ),
  );
  return <ReviewVerdictBand sections={sections} onMutated={review.onMutated} inline />;
}
// A reporter with no product records and no activity events would print as an empty frame.
function leadPrintsEmpty(group: LeadGroup, sections: readonly ReportSectionReadModel[]): boolean {
  if (group.products.some(reportHasContent)) return false;
  const own = sections.filter((section) => section.authorId === group.id);
  return !hasActivityEvents(buildHeadActivityRecords(own));
}
interface ReportAccordionBodyProps {
  readonly scope: "product" | "lead";
  readonly products: WeeklyProductReport[];
  // Full truth: a product without updates stays listed under any section filter.
  readonly portfolio: readonly WeeklyPortfolioProduct[];
  readonly leadGroups: LeadGroup[];
  readonly focusedProductId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly focusedLeadId: string | undefined;
  readonly scrollTargetLeadId?: string | undefined;
  readonly overviewNavigationEpochs: ReadonlyMap<string, number>;
  readonly review: ReviewModel["context"];
  readonly reviewModel?: ReviewModel;
  readonly activitySections?: readonly ReportSectionReadModel[];
  readonly defaultOpenContentSections?: boolean | undefined;
  readonly includesDrafts: boolean;
}

export function ReportAccordionBody({
  scope,
  products,
  portfolio,
  leadGroups,
  focusedProductId,
  scrollTargetProductId,
  focusedLeadId,
  scrollTargetLeadId,
  overviewNavigationEpochs,
  review,
  reviewModel,
  activitySections = [],
  defaultOpenContentSections = false,
  includesDrafts,
}: ReportAccordionBodyProps): JSX.Element {
  const renderAccordion = (report: WeeklyProductReport, leadId?: string) => {
    const targetsInstance = leadId === undefined || focusedLeadId === leadId;
    const targetsProduct = focusedProductId === report.id && targetsInstance;
    const openByDefault =
      targetsProduct || (defaultOpenContentSections && reportHasContent(report));
    return (
      <ProductAccordion
        key={report.id}
        report={report}
        instanceRootId={
          leadId === undefined ? undefined : `report-lead-${leadId}-product-${report.id}`
        }
        defaultOpen={openByDefault}
        highlighted={targetsProduct}
        scrollIntoViewOnHighlight={scrollTargetProductId === report.id && targetsInstance}
        navigationEpoch={scope === "product" ? (overviewNavigationEpochs.get(report.id) ?? 0) : 0}
        review={review}
      />
    );
  };
  if (scope === "lead") {
    return (
      <div className="space-y-6">
        {leadGroups.map((group) => (
          // Stable anchor so a by-lead overview card can scroll/focus this section.
          <LeadSection
            key={group.id}
            groupId={group.id}
            groupName={group.name}
            focused={scrollTargetLeadId === group.id}
            navigationEpoch={overviewNavigationEpochs.get(group.id) ?? 0}
            printEmpty={leadPrintsEmpty(group, activitySections)}
            verdict={
              <SectionVerdict
                groupId={group.id}
                review={review}
                reviewModel={reviewModel}
                activitySections={activitySections}
              />
            }
          >
            {group.products.map((report) => renderAccordion(report, group.id))}
            <ActivityStatusStrip
              Row={ReviewedRow}
              sections={activitySections.filter((section) => section.authorId === group.id)}
              review={review}
            />
          </LeadSection>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {products.filter(reportHasContent).map((report) => renderAccordion(report))}
      <ProductNoUpdatesGroup
        products={portfolio.filter((product) => !product.hasContent)}
        includesDrafts={includesDrafts}
      />
    </div>
  );
}
function LeadSection({
  groupId,
  groupName,
  focused,
  navigationEpoch,
  printEmpty,
  children,
  verdict,
}: {
  readonly groupId: string;
  readonly groupName: string;
  readonly focused: boolean;
  readonly navigationEpoch: number | undefined;
  readonly printEmpty: boolean;
  readonly children: ReactNode;
  readonly verdict: ReactNode;
}) {
  const t = useTranslations("headReports");
  const ref = useRef<HTMLElement | null>(null);
  const groupDisplayName = shortNameFromName(groupName);
  useEffect(() => {
    if (!focused) return;
    const handle = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      el.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
      if (el instanceof HTMLElement) el.focus({ preventScroll: true });
    }, SCROLL_INTO_VIEW_DELAY_MS);
    return () => window.clearTimeout(handle);
  }, [focused, groupId, navigationEpoch]);
  return (
    <section
      ref={ref}
      id={`report-lead-${groupId}`}
      data-feedback-anchor={`report-lead-${groupId}`}
      tabIndex={-1}
      aria-label={groupDisplayName}
      data-print-empty={printEmpty ? "true" : undefined}
      className="space-y-2 scroll-mt-4 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--color-primary)]">{groupDisplayName}</h2>
        {verdict}
      </div>
      {printEmpty ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("portfolio.noUpdates")}</p>
      ) : null}
      {children}
    </section>
  );
}
export function ReportOverviewBand({
  scope,
  portfolio,
  leadOverviewRows,
  mountedProductIds,
  showSectionFilter,
  includesDrafts,
  onNavigate,
}: {
  readonly includesDrafts: boolean;
  readonly scope: "product" | "lead";
  readonly portfolio: WeeklyPortfolioProduct[];
  readonly leadOverviewRows: LeadOverviewRow[];
  readonly mountedProductIds: ReadonlySet<string>;
  readonly showSectionFilter: boolean;
  readonly onNavigate: (targetId: string) => void;
}): JSX.Element {
  if (scope === "lead") {
    return (
      <PortfolioOverviewTable
        scope="lead"
        leads={leadOverviewRows}
        showSectionFilter={showSectionFilter}
        includesDrafts={includesDrafts}
        onNavigate={onNavigate}
      />
    );
  }
  return (
    <PortfolioOverviewTable
      products={portfolio}
      mountedProductIds={mountedProductIds}
      showSectionFilter={showSectionFilter}
      includesDrafts={includesDrafts}
      onNavigate={onNavigate}
    />
  );
}
export function ToolbarExportControl({
  canExportPdf,
  reportId,
  periodStatus,
}: {
  canExportPdf: boolean;
  reportId: string;
  periodStatus: PeriodStatus;
}): JSX.Element | null {
  if (canExportPdf && periodStatus === "published") {
    return <ExportPdfButton reportId={reportId} periodStatus={periodStatus} />;
  }
  return null;
}
export function AcknowledgeSurface({
  reviewModel,
  reportId,
}: {
  readonly reviewModel: ReviewModel;
  readonly reportId: string;
}): JSX.Element | null {
  if (!reviewModel.context || reviewModel.groups.length === 0) return null;
  return (
    <div data-testid="acknowledge-body" data-print-hide="true">
      <ReviewAcknowledgeBar
        reportId={reportId}
        groups={reviewModel.groups}
        currentUserId={reviewModel.context.currentUserId}
        isHeadOrAdmin={reviewModel.isHeadOrAdmin}
      />
    </div>
  );
}
export function ReviewModeVerdictSurface({
  reportId,
  reviewModel,
  reviewMode,
  onNavigateSection,
}: {
  readonly reportId: string;
  readonly reviewModel: ReviewModel;
  readonly reviewMode: ReviewMode;
  readonly onNavigateSection?: ((reportSectionId: string) => void) | undefined;
}): JSX.Element | null {
  if (reviewMode !== "review" || !reviewModel.context) return null;
  return (
    <ReviewVerdictBand
      key={reportId}
      sections={reviewModel.sections}
      onMutated={reviewModel.context.onMutated}
      onNavigateSection={onNavigateSection}
    />
  );
}
