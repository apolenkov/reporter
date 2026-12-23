"use client";

import { type JSX, type ReactNode, useState } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../shared/ui/feedback/page-state/report-states";
import { RecordOmissionNotice } from "../../../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { ReportBreadcrumb } from "../../../../../shared/ui/report-shell/report-breadcrumb/report-breadcrumb";
import {
  DocumentActionGroup,
  ReportToolbar,
} from "../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { PeriodNavigator } from "../../../../period";
import { ReportHeaderStatus } from "../../report-summary/report-header-status";
import type { ReportPublication } from "../../report-summary/report-publication";
import { useWeeklyReportPage } from "../use-weekly-report-page";
import { PeriodLifecycleActions } from "../weekly-report-actions/period-lifecycle-actions";
import { useReportJump } from "../weekly-report-actions/use-report-jump";
import { ReportContent } from "../weekly-report-content/weekly-report-content";
import { ToolbarExportControl } from "../weekly-report-content/weekly-report-page-content";
import { WeeklyReportSkeleton } from "../weekly-report-query-transition/weekly-report-skeleton";
import type { ReadyWeeklyReportPage, WeeklyReportPageProps } from "./weekly-report-page.types";

function WeeklyReportHeader({
  page,
  documentActionsLeading,
  headerContextLabel,
  liveLabel,
  publication,
}: {
  readonly page: ReadyWeeklyReportPage;
  readonly documentActionsLeading?: ReactNode;
  readonly headerContextLabel?: ReactNode;
  readonly liveLabel?: string | undefined;
  readonly publication?: ReportPublication | undefined;
}) {
  const t = useTranslations("headReports");
  const showLeadingExport =
    (documentActionsLeading !== undefined && documentActionsLeading !== null) ||
    (documentActionsLeading === undefined &&
      page.canExportPdf &&
      page.periodStatus === "published");
  const exportAction = showLeadingExport
    ? (documentActionsLeading ?? (
        <ToolbarExportControl
          canExportPdf={page.canExportPdf}
          reportId={page.reportId}
          periodStatus={page.periodStatus}
        />
      ))
    : undefined;
  return (
    <header
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className="flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <ReportBreadcrumb label={page.periodLabel} />
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
            {t("shell.statusReport")}
          </h1>
          <ReportHeaderStatus
            periodStatus={page.periodStatus}
            liveLabel={liveLabel}
            archived={page.archived}
            submitted={page.submitted}
            total={page.total}
            publicationReadiness={page.publicationReadiness}
            publication={publication}
          />
          {page.showPublishHint && (
            <span className="text-compact text-[var(--color-muted-foreground)]">
              {t("shell.publishRequirementHint")}
            </span>
          )}
          {headerContextLabel}
        </div>
      </div>
      <DocumentActionGroup>
        <PeriodLifecycleActions page={page} exportAction={exportAction} />
      </DocumentActionGroup>
    </header>
  );
}

function WeeklyReportContextToolbar({
  page,
  contextControls,
  contextControlsLeading,
}: {
  readonly page: ReadyWeeklyReportPage;
  readonly contextControls?: ReactNode;
  readonly contextControlsLeading?: ReactNode;
}) {
  return (
    <ReportToolbar
      layoutKey="report-context-toolbar"
      contextControls={
        contextControls ?? (
          <>
            {contextControlsLeading}
            <PeriodNavigator
              periods={page.periods}
              urlBuilder={(periodId) => `/head/report/${encodeURIComponent(periodId)}`}
            />
          </>
        )
      }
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
      canReviewAny={page.canReviewAny}
      reviewMode={page.reviewMode}
      onReviewModeChange={page.handlers.setReviewMode}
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
  documentActionsLeading,
  contextControls,
  contextControlsLeading,
  headerContextLabel,
  liveLabel,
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
    <div className="space-y-4" data-layout-key="report-page" data-layout-stability="position-width">
      <WeeklyReportHeader
        page={page}
        documentActionsLeading={documentActionsLeading}
        headerContextLabel={headerContextLabel}
        liveLabel={liveLabel}
        publication={publication}
      />
      <WeeklyReportContextToolbar
        page={page}
        contextControls={contextControls}
        contextControlsLeading={contextControlsLeading}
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
