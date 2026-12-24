import type { PeriodStatus, ReportSectionReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { ExportPdfButton } from "../../../../pdf-export";
import {
  buildHeadActivityRecords,
  hasActivityEvents,
  reportHasContent,
} from "../../../../report-sections";
import type { ReviewMode, ReviewModel } from "../../../../review";
import { ReviewAcknowledgeBar, ReviewVerdictBand } from "../../../../review";
import { SCROLL_INTO_VIEW_DELAY_MS } from "../../product/accordion-tokens";
import { DirectionsCard } from "../../report-page/directions-card";
import { REPORT_CARD_CLASS, ReportProducts } from "../../report-page/product-list-card";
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
interface ReportLeadBodyProps {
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
}

export function ReportLeadBody({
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
}: ReportLeadBodyProps): JSX.Element {
  return (
    <div className="space-y-4">
      {leadGroups.map((group) => {
        const sections = activitySections.filter((section) => section.authorId === group.id);
        return (
          // Stable anchor so a jump can scroll to and focus this card.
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
            <ReportProducts
              reports={group.products}
              rootPrefix={`report-lead-${group.id}-product-`}
              focusedProductId={focusedLeadId === group.id ? focusedProductId : undefined}
              scrollTargetProductId={focusedLeadId === group.id ? scrollTargetProductId : undefined}
              openContent={defaultOpenContentSections}
              review={review}
            />
            <DirectionsCard
              sections={sections}
              review={review}
              lead={shortNameFromName(group.name)}
            />
          </LeadSection>
        );
      })}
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
      className={`${REPORT_CARD_CLASS} scroll-mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2`}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
        <h2 className="text-lg font-semibold">{groupDisplayName}</h2>
        {verdict}
      </div>
      {printEmpty ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("portfolio.noUpdates")}</p>
      ) : null}
      {children}
    </section>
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
