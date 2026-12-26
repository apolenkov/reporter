"use client";

import { type JSX, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../shared/ui/feedback/page-state/report-states";
import { RecordOmissionNotice } from "../../../../../shared/ui/feedback/record-omission-notice";
import { PageStaleContext } from "../../../../../shared/ui/feedback/stale-data/page-stale";
import { StaleDataNotice } from "../../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { quietHistoryControls } from "../../report-page/report-page-controls";
import { ReportPageHeader } from "../../report-page/report-page-header";
import { ReportPageTabs } from "../../report-page/report-page-tabs";
import { useWeeklyReportPage } from "../use-weekly-report-page";
import { PeriodLifecycleActions } from "../weekly-report-actions/period-lifecycle-actions";
import { ReaderMemory } from "../weekly-report-actions/reader-memory";
import { useReportJump } from "../weekly-report-actions/use-report-jump";
import { ReportContent } from "../weekly-report-content/weekly-report-content";
import { ToolbarExportControl } from "../weekly-report-content/weekly-report-page-content";
import { WeeklyReportSkeleton } from "../weekly-report-query-transition/weekly-report-skeleton";
import type { ReadyWeeklyReportPage, WeeklyReportPageProps } from "./weekly-report-page.types";

interface WeeklyReportHeaderProps extends Pick<
  WeeklyReportPageProps,
  "controls" | "exportAction" | "publication"
> {
  readonly page: ReadyWeeklyReportPage;
}

function ownExportControl(props: WeeklyReportHeaderProps) {
  const { page, exportAction } = props;
  if (exportAction !== undefined || !page.canExportPdf || page.periodStatus !== "published") {
    return undefined;
  }
  return (
    <ToolbarExportControl
      canExportPdf={page.canExportPdf}
      reportId={page.reportId}
      periodStatus={page.periodStatus}
    />
  );
}

function WeeklyReportHeader(props: WeeklyReportHeaderProps) {
  const t = useTranslations("headReports");
  const exportAction = props.exportAction ?? ownExportControl(props);
  return (
    <ReportPageHeader
      periodStart={props.page.periods[0]?.periodStart}
      periodLabel={props.page.periodLabel}
      controls={props.controls && quietHistoryControls(props.controls, props.page.stale !== null)}
      status={{
        periodStatus: props.page.periodStatus,
        archived: props.page.archived,
        submitted: props.page.submitted,
        total: props.page.total,
        publicationReadiness: props.page.publicationReadiness,
        publication: props.publication,
      }}
      hint={props.page.showPublishHint ? t("shell.publishRequirementHint") : undefined}
      actions={
        <PageStaleContext.Provider value={props.page.stale !== null}>
          <PeriodLifecycleActions page={props.page} exportAction={exportAction} />
        </PageStaleContext.Provider>
      }
    />
  );
}

interface WeeklyReportBodyProps {
  readonly page: ReadyWeeklyReportPage;
  readonly scope: "product" | "lead";
  readonly initialFocusedLeadId: string | undefined;
  readonly onNavigateAuthor: ((authorId: string) => void) | undefined;
}

interface OverviewNavigationState {
  readonly basis: string;
  readonly targetId: string | undefined;
  readonly epochs: ReadonlyMap<string, number>;
}

// Overview-card clicks lift their target into React state here; the accordion
// and lead sections react to it. No component reaches into another's DOM.
// The report/deep-link basis rides inside the state (render-phase
// adjustment) so a stale overview target can never shadow the fresh
// focusedProductId after the basis changes while this body stays mounted.
function useOverviewNavigation(props: WeeklyReportBodyProps) {
  const navBasis = `${props.page.reportId}::${props.page.focusedProductId ?? ""}::${props.scope}::${props.initialFocusedLeadId ?? ""}`;
  const [overviewNavigation, setOverviewNavigation] = useState<OverviewNavigationState>({
    basis: navBasis,
    targetId: undefined,
    epochs: new Map(),
  });
  if (overviewNavigation.basis !== navBasis) {
    setOverviewNavigation({ basis: navBasis, targetId: undefined, epochs: new Map() });
  }
  const navigateOverview = (targetId: string) => {
    if (props.page.submittedOnly) props.page.handlers.setSubmissionFilter("all");
    setOverviewNavigation((current) => {
      const epochs = new Map(current.epochs);
      epochs.set(targetId, (epochs.get(targetId) ?? 0) + 1);
      return { basis: navBasis, targetId, epochs };
    });
  };
  useReportJump(props.page, navigateOverview);
  return { overviewNavigation, navigateOverview };
}

interface WeeklyReportBodyModel {
  readonly focusedProductId: string | undefined;
  readonly focusedLeadId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly scrollTargetLeadId: string | undefined;
  readonly overviewNavigationEpochs: ReadonlyMap<string, number>;
  readonly defaultOpenContentSections: boolean;
  readonly navigateOverview: (targetId: string) => void;
}

function bodyFocusedLeadId(props: WeeklyReportBodyProps, navigation: OverviewNavigationState) {
  if (props.scope !== "lead") return undefined;
  return navigation.targetId ?? props.initialFocusedLeadId;
}

function bodyScrollTargetProductId(
  props: WeeklyReportBodyProps,
  focusedProductId: string | undefined,
) {
  if (props.page.reviewMode === "review" && props.scope === "lead") return undefined;
  return focusedProductId;
}

function reportBodyModel(
  props: WeeklyReportBodyProps,
  navigation: OverviewNavigationState,
  navigateOverview: (targetId: string) => void,
) {
  const focusedProductId = navigation.targetId ?? props.page.focusedProductId;
  const focusedLeadId = bodyFocusedLeadId(props, navigation);
  const leadFocused =
    props.scope === "lead" &&
    (props.page.reviewMode === "review" || navigation.targetId !== undefined);
  return {
    focusedProductId,
    focusedLeadId,
    scrollTargetProductId: bodyScrollTargetProductId(props, focusedProductId),
    scrollTargetLeadId: leadFocused ? focusedLeadId : undefined,
    overviewNavigationEpochs: navigation.epochs,
    defaultOpenContentSections: props.page.archived || props.page.periodStatus === "published",
    navigateOverview,
  };
}

interface WeeklyReportContentViewProps {
  readonly page: ReadyWeeklyReportPage;
  readonly scope: "product" | "lead";
  readonly body: WeeklyReportBodyModel;
  readonly onNavigateAuthor: ((authorId: string) => void) | undefined;
}

function WeeklyReportContentView(props: WeeklyReportContentViewProps) {
  return (
    <ReportContent
      hasAnyContent={props.page.hasAnyContent}
      submissionCount={props.page.submitted}
      periodLabel={props.page.periodLabel}
      scope={props.scope}
      activitySections={props.page.activitySections}
      portfolio={props.page.portfolio}
      reviewModel={props.page.reviewModel}
      reportId={props.page.reportId}
      accordion={props.page.accordion}
      reviewEnabled={props.page.reviewEnabled}
      reviewMode={props.page.reviewMode}
      submittedOnly={props.page.submittedOnly}
      submissionFilter={props.page.submissionFilter}
      onFilterChange={props.page.handlers.setSubmissionFilter}
      focusedProductId={props.body.focusedProductId}
      scrollTargetProductId={props.body.scrollTargetProductId}
      focusedLeadId={props.body.focusedLeadId}
      scrollTargetLeadId={props.body.scrollTargetLeadId}
      overviewNavigationEpochs={props.body.overviewNavigationEpochs}
      defaultOpenContentSections={props.body.defaultOpenContentSections}
      onNavigateOverview={props.body.navigateOverview}
      onNavigateAuthor={props.onNavigateAuthor}
      allProducts={props.page.allProducts}
      reviewUnavailableNotice={props.page.reviewUnavailableNotice}
    />
  );
}

function WeeklyReportBody(props: WeeklyReportBodyProps) {
  const { overviewNavigation, navigateOverview } = useOverviewNavigation(props);
  const body = reportBodyModel(props, overviewNavigation, navigateOverview);
  return (
    <PageStaleContext.Provider value={props.page.stale !== null}>
      <RecordOmissionNotice summary={props.page.shownRecordOmissions} />
      <WeeklyReportContentView
        page={props.page}
        scope={props.scope}
        body={body}
        onNavigateAuthor={props.onNavigateAuthor}
      />
    </PageStaleContext.Provider>
  );
}

function weeklyReportPageParams(props: WeeklyReportPageProps) {
  const loadingAudience = props.loadingAudience ?? "head";
  return {
    reportId: props.reportId,
    redirectToCanonical: props.redirectToCanonical,
    canonicalBasePath: props.canonicalBasePath ?? "/head/report",
    authorId: props.authorId,
    scope: props.scope ?? "product",
    reviewIntent: props.reviewIntent,
    onReviewModeChange: props.onReviewModeChange,
    loadingAudience,
    titlePage: props.titlePage ?? (loadingAudience === "viewer" ? "report" : "headReport"),
  };
}

interface WeeklyReportReviewTabsProps {
  readonly page: ReadyWeeklyReportPage;
  readonly controls: WeeklyReportPageProps["controls"];
}

function WeeklyReportReviewTabs(props: WeeklyReportReviewTabsProps) {
  return (
    <ReportPageTabs
      controls={props.controls}
      review={
        props.page.reviewEnabled && props.page.canReviewAny
          ? { value: props.page.reviewMode, onChange: props.page.handlers.setReviewMode }
          : undefined
      }
    />
  );
}

interface WeeklyReportLoadFailureProps {
  readonly retrying: boolean;
  readonly onRetry: () => void;
  readonly t: AppTranslator<"headReports">;
}

function WeeklyReportLoadFailure(props: WeeklyReportLoadFailureProps) {
  return (
    <PageState
      title={props.t("notices.loadFailedTitle")}
      description={props.t("notices.loadFailedBody")}
      retry={{
        label: props.t("notices.retry"),
        retrying: props.retrying,
        onRetry: props.onRetry,
      }}
    />
  );
}

interface WeeklyReportReadyViewProps extends WeeklyReportHeaderProps {
  readonly onNavigateAuthor: ((authorId: string) => void) | undefined;
  readonly scope: "product" | "lead";
  readonly authorId: string | undefined;
}

function WeeklyReportReadyView(props: WeeklyReportReadyViewProps) {
  return (
    <div
      className="head-dashboard-route app-page-stack"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <WeeklyReportHeader
        page={props.page}
        controls={props.controls}
        exportAction={props.exportAction}
        publication={props.publication}
      />
      <WeeklyReportReviewTabs page={props.page} controls={props.controls} />
      {props.page.stale ? (
        <StaleDataNotice
          updatedAt={props.page.stale.updatedAt}
          retrying={props.page.stale.retrying}
          onRetry={props.page.stale.retry}
        />
      ) : null}
      <WeeklyReportBody
        page={props.page}
        scope={props.scope}
        initialFocusedLeadId={props.authorId}
        onNavigateAuthor={props.onNavigateAuthor}
      />
    </div>
  );
}

function noticeState(notice: "not-found" | "no-period") {
  return notice === "not-found" ? <ReportNotFoundState /> : <NoPeriodState />;
}

export function WeeklyReportPage(props: WeeklyReportPageProps): JSX.Element | null {
  const t = useTranslations("headReports");
  const params = weeklyReportPageParams(props);
  const page = useWeeklyReportPage(params);
  if (page.kind === "loading") return <WeeklyReportSkeleton audience={params.loadingAudience} />;
  if (page.kind === "failed") {
    return <WeeklyReportLoadFailure retrying={page.retrying} onRetry={page.retry} t={t} />;
  }
  if (page.kind === "notice") return noticeState(page.notice);
  if (page.kind === "empty") return null;
  return (
    <ReaderMemory id={page.reportId} audience={props.controls?.audience}>
      <WeeklyReportReadyView
        page={page}
        scope={params.scope}
        authorId={props.authorId}
        exportAction={props.exportAction}
        controls={props.controls}
        publication={props.publication}
        onNavigateAuthor={props.onNavigateAuthor}
      />
    </ReaderMemory>
  );
}
