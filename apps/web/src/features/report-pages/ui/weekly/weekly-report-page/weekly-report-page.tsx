"use client";

import { type JSX, useState } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../shared/ui/feedback/page-state/report-states";
import { RecordOmissionNotice } from "../../../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { ReportPageHeader } from "../../report-page/report-page-header";
import { ReportPageTabs } from "../../report-page/report-page-tabs";
import { useWeeklyReportPage } from "../use-weekly-report-page";
import { PeriodLifecycleActions } from "../weekly-report-actions/period-lifecycle-actions";
import { useReportJump } from "../weekly-report-actions/use-report-jump";
import { ReportContent } from "../weekly-report-content/weekly-report-content";
import { ToolbarExportControl } from "../weekly-report-content/weekly-report-page-content";
import { WeeklyReportSkeleton } from "../weekly-report-query-transition/weekly-report-skeleton";
import type { ReadyWeeklyReportPage, WeeklyReportPageProps } from "./weekly-report-page.types";

function WeeklyReportHeader({
  page,
  controls,
  exportAction,
  publication,
}: Pick<WeeklyReportPageProps, "controls" | "exportAction" | "publication"> & {
  readonly page: ReadyWeeklyReportPage;
}) {
  const t = useTranslations("headReports");
  const ownExport =
    exportAction === undefined && page.canExportPdf && page.periodStatus === "published" ? (
      <ToolbarExportControl
        canExportPdf={page.canExportPdf}
        reportId={page.reportId}
        periodStatus={page.periodStatus}
      />
    ) : undefined;
  return (
    <ReportPageHeader
      periodStart={page.periods[0]?.periodStart}
      periodLabel={page.periodLabel}
      controls={controls}
      status={{
        periodStatus: page.periodStatus,
        archived: page.archived,
        submitted: page.submitted,
        total: page.total,
        publicationReadiness: page.publicationReadiness,
        publication,
      }}
      hint={page.showPublishHint ? t("shell.publishRequirementHint") : undefined}
      actions={<PeriodLifecycleActions page={page} exportAction={exportAction ?? ownExport} />}
    />
  );
}

function WeeklyReportBody({
  page,
  scope,
  initialFocusedLeadId,
  onNavigateAuthor,
}: {
  readonly page: ReadyWeeklyReportPage;
  readonly scope: "product" | "lead";
  readonly initialFocusedLeadId: string | undefined;
  readonly onNavigateAuthor: ((authorId: string) => void) | undefined;
}) {
  // Overview-card clicks lift their target into React state here; the accordion
  // and lead sections react to it. No component reaches into another's DOM.
  // The report/deep-link basis rides inside the state (render-phase
  // adjustment) so a stale overview target can never shadow the fresh
  // focusedProductId after the basis changes while this body stays mounted.
  const navBasis = `${page.reportId}::${page.focusedProductId ?? ""}::${scope}::${initialFocusedLeadId ?? ""}`;
  const [overviewNavigation, setOverviewNavigation] = useState<{
    readonly basis: string;
    readonly targetId: string | undefined;
    readonly epochs: ReadonlyMap<string, number>;
  }>({ basis: navBasis, targetId: undefined, epochs: new Map() });
  if (overviewNavigation.basis !== navBasis) {
    setOverviewNavigation({
      basis: navBasis,
      targetId: undefined,
      epochs: new Map(),
    });
  }
  const focusedTargetId = overviewNavigation.targetId;
  const focusedProductId = focusedTargetId ?? page.focusedProductId;
  const focusedLeadId = scope === "lead" ? (focusedTargetId ?? initialFocusedLeadId) : undefined;
  const navigateOverview = (targetId: string): void => {
    if (page.submittedOnly) page.handlers.setSubmissionFilter("all");
    setOverviewNavigation((current) => {
      const epochs = new Map(current.epochs);
      epochs.set(targetId, (epochs.get(targetId) ?? 0) + 1);
      return { basis: navBasis, targetId, epochs };
    });
  };
  useReportJump(page, navigateOverview);

  return (
    <ReportContent
      hasAnyContent={page.hasAnyContent}
      submissionCount={page.submitted}
      periodLabel={page.periodLabel}
      scope={scope}
      activitySections={page.activitySections}
      portfolio={page.portfolio}
      leadOverviewRows={page.leadOverviewRows}
      reviewModel={page.reviewModel}
      reportId={page.reportId}
      accordion={page.accordion}
      reviewEnabled={page.reviewEnabled}
      reviewMode={page.reviewMode}
      submittedOnly={page.submittedOnly}
      submissionFilter={page.submissionFilter}
      onFilterChange={page.handlers.setSubmissionFilter}
      focusedProductId={focusedProductId}
      scrollTargetProductId={
        page.reviewMode === "review" && scope === "lead" ? undefined : focusedProductId
      }
      focusedLeadId={focusedLeadId}
      scrollTargetLeadId={
        scope === "lead" && (page.reviewMode === "review" || focusedTargetId !== undefined)
          ? focusedLeadId
          : undefined
      }
      overviewNavigationEpochs={overviewNavigation.epochs}
      defaultOpenContentSections={page.archived || page.periodStatus === "published"}
      onNavigateOverview={navigateOverview}
      onNavigateAuthor={onNavigateAuthor}
      allProducts={page.allProducts}
      reviewUnavailableNotice={page.reviewUnavailableNotice}
    />
  );
}

export function WeeklyReportPage({
  reportId,
  redirectToCanonical,
  canonicalBasePath = "/head/report",
  authorId,
  scope = "product",
  reviewIntent,
  onReviewModeChange,
  onNavigateAuthor,
  exportAction,
  controls,
  publication,
  loadingAudience = "head",
}: WeeklyReportPageProps): JSX.Element | null {
  const t = useTranslations("headReports");
  const page = useWeeklyReportPage({
    reportId,
    redirectToCanonical,
    canonicalBasePath,
    authorId,
    scope,
    reviewIntent,
    onReviewModeChange,
  });

  if (page.kind === "loading") {
    return <WeeklyReportSkeleton audience={loadingAudience} />;
  }
  if (page.kind === "failed") {
    return (
      <PageState
        title={t("notices.loadFailedTitle")}
        description={t("notices.loadFailedBody")}
        retry={{ label: t("notices.retry"), retrying: page.retrying, onRetry: page.retry }}
      />
    );
  }
  if (page.kind === "notice") {
    return page.notice === "not-found" ? <ReportNotFoundState /> : <NoPeriodState />;
  }
  if (page.kind === "empty") {
    return null;
  }

  return (
    // The dashboard's plain canvas: the head reads both as one tool.
    <div
      className="head-dashboard-route space-y-4"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <WeeklyReportHeader
        page={page}
        controls={controls}
        exportAction={exportAction}
        publication={publication}
      />
      <ReportPageTabs
        controls={controls}
        review={
          page.reviewEnabled && page.canReviewAny
            ? { value: page.reviewMode, onChange: page.handlers.setReviewMode }
            : undefined
        }
      />
      {page.stale ? (
        <StaleDataNotice
          updatedAt={page.stale.updatedAt}
          retrying={page.stale.retrying}
          onRetry={page.stale.retry}
        />
      ) : null}
      <RecordOmissionNotice summary={page.shownRecordOmissions} />
      <WeeklyReportBody
        page={page}
        scope={scope}
        initialFocusedLeadId={authorId}
        onNavigateAuthor={onNavigateAuthor}
      />
    </div>
  );
}
