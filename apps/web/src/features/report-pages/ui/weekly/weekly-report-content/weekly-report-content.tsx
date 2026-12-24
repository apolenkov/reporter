import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../../../shared/hooks/browser/use-focus-after-row-removed";
import type {
  LeadOverviewRow,
  WeeklyPortfolioProduct,
  WeeklyProductReport,
} from "../../../../report-sections";
import type { ReviewMode, ReviewModel, SubmissionFilter } from "../../../../review";
import { RecordCommentDraftProvider } from "../../../../review";
import { DirectionsCard } from "../../report-page/directions-card";
import { ProductListCard, SubmissionFilterMenu } from "../../report-page/product-list-card";
import { buildProductList, statusCountsText } from "../../report-page/product-list-model";
import { ReportEmptyState } from "./weekly-report-empty-state";
import {
  AcknowledgeSurface,
  ReportLeadBody,
  ReviewModeVerdictSurface,
} from "./weekly-report-page-content";
import type { AccordionModel } from "./weekly-report-page-helpers";
import { isSubmittedSection } from "./weekly-report-page-helpers";

export interface ReportContentProps {
  readonly onNavigateAuthor?: ((authorId: string) => void) | undefined;
  readonly reviewUnavailableNotice?: string | null | undefined;
  readonly hasAnyContent: boolean;
  readonly submissionCount: number;
  readonly periodLabel: string;
  readonly scope: "product" | "lead";
  // Lead sections for Project Activities; same submitted-only filter as the
  // accordion so unreviewed draft activity never leaks to head/viewer.
  readonly activitySections: readonly ReportSectionReadModel[];
  readonly portfolio: WeeklyPortfolioProduct[];
  // Every product with drafts counted in; absent when the filter leaves none out.
  readonly allProducts?: readonly WeeklyProductReport[] | undefined;
  readonly leadOverviewRows: LeadOverviewRow[];
  readonly reviewModel: ReviewModel;
  readonly reportId: string;
  readonly accordion: AccordionModel;
  readonly reviewEnabled: boolean;
  readonly reviewMode: ReviewMode;
  readonly submittedOnly: boolean;
  readonly submissionFilter: SubmissionFilter;
  readonly onFilterChange: (next: SubmissionFilter) => void;
  readonly focusedProductId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly focusedLeadId: string | undefined;
  readonly scrollTargetLeadId?: string | undefined;
  readonly overviewNavigationEpochs: ReadonlyMap<string, number>;
  readonly defaultOpenContentSections: boolean;
  readonly onNavigateOverview: (targetId: string) => void;
}

function ReviewVerdicts(props: ReportContentProps) {
  const navigateSection = (sectionId: string) => {
    const section = props.activitySections.find((row) => row.reportSectionId === sectionId);
    if (section) props.onNavigateAuthor?.(section.authorId);
  };
  return (
    <ReviewModeVerdictSurface
      reportId={props.reportId}
      reviewModel={props.reviewModel}
      reviewMode={props.reviewMode}
      onNavigateSection={props.onNavigateAuthor ? navigateSection : undefined}
    />
  );
}

function ProductScope(props: ReportContentProps) {
  const model = buildProductList({
    portfolio: props.portfolio,
    allProducts: props.allProducts ?? props.accordion.products,
    shownProducts: props.accordion.products,
  });
  const review = props.reviewMode === "review" ? props.reviewModel.context : undefined;
  const sections = props.submittedOnly
    ? props.activitySections.filter(isSubmittedSection)
    : props.activitySections;
  return (
    <>
      <ReviewVerdicts {...props} />
      <ProductListCard
        model={model}
        includesDrafts={!props.activitySections.every(isSubmittedSection)}
        filter={
          props.reviewEnabled
            ? { value: props.submissionFilter, onChange: props.onFilterChange }
            : undefined
        }
        focusedProductId={props.focusedProductId}
        scrollTargetProductId={props.scrollTargetProductId}
        navigationEpochs={props.overviewNavigationEpochs}
        openContent={props.defaultOpenContentSections}
        review={review}
        onOpenDraft={props.onNavigateOverview}
      />
      <DirectionsCard sections={sections} review={review} />
    </>
  );
}

// How many leads the cards below belong to and how their statuses split.
function LeadCounts(props: ReportContentProps) {
  const t = useTranslations("headReports");
  const worst = new Map(props.leadOverviewRows.map((row) => [row.id, row.worstStatus]));
  const list = statusCountsText(
    props.accordion.leadGroups.map((group) => worst.get(group.id) ?? "empty"),
    t,
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <p className="text-lg font-semibold">
        {t("page.leadsTitle", { count: props.accordion.leadGroups.length })}
      </p>
      <span className="text-compact text-[var(--color-muted-foreground)]">
        {t(
          props.activitySections.every(isSubmittedSection)
            ? "page.statusesSubmitted"
            : "page.statusesWithDrafts",
          { list },
        )}
      </span>
      {props.reviewEnabled ? (
        <SubmissionFilterMenu value={props.submissionFilter} onChange={props.onFilterChange} />
      ) : null}
    </div>
  );
}

function LeadScope(props: ReportContentProps) {
  return (
    <>
      <LeadCounts {...props} />
      <ReportLeadBody
        leadGroups={props.accordion.leadGroups}
        focusedProductId={props.focusedProductId}
        scrollTargetProductId={props.scrollTargetProductId}
        focusedLeadId={props.focusedLeadId}
        scrollTargetLeadId={props.scrollTargetLeadId}
        overviewNavigationEpochs={props.overviewNavigationEpochs}
        defaultOpenContentSections={props.defaultOpenContentSections}
        review={props.reviewMode === "review" ? props.reviewModel.context : undefined}
        reviewModel={props.reviewModel}
        activitySections={
          props.submittedOnly
            ? props.activitySections.filter(isSubmittedSection)
            : props.activitySections
        }
      />
    </>
  );
}

// Empty-state keys off FULL content (head-report-visibility), never the
// submitted count; otherwise review surfaces + submitted-only-filtered accordion.
export function ReportContent(props: ReportContentProps): JSX.Element {
  const t = useTranslations("headReports");
  const sectionsRef = useFocusAfterRowRemoved<HTMLElement>(
    props.hasAnyContent
      ? props.accordion.leadGroups.length + props.accordion.products.length + 1
      : 0,
  );
  return (
    <RecordCommentDraftProvider reportId={props.reportId}>
      <section
        ref={sectionsRef}
        tabIndex={-1}
        aria-label={t("content.sectionsAria")}
        className="space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        {props.reviewUnavailableNotice ? (
          <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
            {props.reviewUnavailableNotice}
          </p>
        ) : null}
        <ReportContentBody {...props} />
        <AcknowledgeSurface reviewModel={props.reviewModel} reportId={props.reportId} />
      </section>
    </RecordCommentDraftProvider>
  );
}

function ReportContentBody(props: ReportContentProps) {
  if (!props.hasAnyContent) {
    return (
      <ReportEmptyState periodLabel={props.periodLabel} submissionCount={props.submissionCount} />
    );
  }

  return (
    <div
      data-layout-key="report-body-continuation"
      data-layout-stability="position-width"
      data-feedback-anchor="weekly-report-sections"
      className="space-y-4"
    >
      {props.scope === "lead" ? <LeadScope {...props} /> : <ProductScope {...props} />}
    </div>
  );
}
