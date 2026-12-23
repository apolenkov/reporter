"use client";

import type {
  ActivityLiveResponse,
  SubmissionDashboardRow,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import type { AppLocale } from "../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useHydratedClient } from "../../../shared/hooks/browser/use-hydrated-client";
import { SessionContext, useOrganizationTimeZone } from "../../../shared/lib/auth/session-provider";
import { formatWeekLabel } from "../../../shared/lib/format/format-date";
import type { DashboardQueueFilter } from "../../../shared/lib/navigation/dashboard-view-state";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import type { MappedReviewDashboard, MappedWeeklyDashboard } from "../model/dashboard";
import { AlertBar } from "./alert-bar";
import { BlockedAtRiskTable } from "./blocked-at-risk-table";
import {
  dashboardPanelModel,
  groupScopeAvailable,
  revealEscalationsBlock,
  usePendingReopenLeadIds,
} from "./dashboard-parts/dashboard-panel-helpers";
import { DashboardRevokeAllControl } from "./dashboard-revoke-all-control";
import {
  DashboardActivityIssue,
  DashboardReviewIssue,
  DashboardSourceSlot,
  type DashboardSourceState,
} from "./dashboard-source-slot/dashboard-source-slot";
import { KpiCards } from "./dashboard-source-slot/kpi-cards";
import { LeadSummaryTable } from "./dashboard-source-slot/lead-summary-table";
import { ReopenRequestsCard } from "./reopen-requests-card/reopen-requests-card";

export interface DashboardContentProps {
  readonly organizationName: string;
  readonly activity?: ActivityLiveResponse | undefined;
  readonly activityState: DashboardSourceState;
  readonly review?: SubmissionDashboardRow[] | undefined;
  readonly reviewState: DashboardSourceState;
  readonly weeklyReport?: WeeklyReportReadModel | undefined;
  readonly weeklyState: DashboardSourceState;
  readonly revokeAllPending: boolean;
  readonly revokeAllFailure?: string | undefined;
  readonly onRevokeAll: (reportId: string, onSuccess: () => void) => void;
  readonly onClearRevokeAllFailure?: (() => void) | undefined;
  readonly onRefreshDashboard: () => void;
  readonly queueFilter?: DashboardQueueFilter | null | undefined;
  readonly queueHref?: string | undefined;
  readonly risksExpanded?: boolean | undefined;
  readonly risksHref?: string | undefined;
  readonly onRisksExpandedChange?: ((expanded: boolean) => void) | undefined;
}

function DashboardHeader({
  weekLabel,
  organizationName,
}: {
  readonly weekLabel: string | null | undefined;
  readonly organizationName: string;
}) {
  const t = useTranslations("headDashboard");
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
          {t("header.title")}
        </h1>
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {weekLabel
            ? t("header.periodOrg", { weekLabel, organizationName })
            : t("header.loadingPeriod")}
        </p>
      </div>
    </header>
  );
}

export interface DashboardPanelsProps {
  readonly activitySource: DashboardSourceState;
  readonly queue?: MappedReviewDashboard | undefined;
  readonly queueSource: DashboardSourceState;
  readonly reviewReady: boolean;
  readonly reviewSource: DashboardSourceState;
  readonly weeklySource: DashboardSourceState;
  readonly weekly?: MappedWeeklyDashboard | undefined;
  readonly weeklyReport?: WeeklyReportReadModel | undefined;
  readonly reminderRuleId: string | null;
  readonly onRefreshDashboard: () => void;
  readonly queueFilter?: DashboardQueueFilter | null | undefined;
  readonly queueHref?: string | undefined;
  readonly risksExpanded?: boolean | undefined;
  readonly risksHref?: string | undefined;
  readonly onRisksExpandedChange?: ((expanded: boolean) => void) | undefined;
  readonly onRisksActivate?: (() => void) | undefined;
  readonly groupScopeVisible?: boolean | undefined;
  readonly queueLoaded?: boolean | undefined;
  readonly now?: Date | undefined;
}

function DashboardKpiPanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
  return (
    <DashboardSourceSlot
      kind="kpi"
      ready={props.weekly !== undefined}
      source={props.weeklySource}
      title={t("panels.kpi")}
    >
      {props.weekly ? (
        <KpiCards
          data={props.weekly.kpi}
          queueHref={props.queueHref}
          risksHref={props.risksHref}
          queueFiltered={props.queueFilter === "pending"}
          risksExpanded={props.risksExpanded ?? false}
          onRisksActivate={props.onRisksActivate}
        />
      ) : null}
    </DashboardSourceSlot>
  );
}

function DashboardQueuePanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
  const reportId = props.weeklyReport?.reportId;
  return (
    <DashboardSourceSlot
      kind="leads"
      ready={props.queue !== undefined}
      source={props.queueSource}
      title={t("panels.summary")}
    >
      {props.queue && reportId ? (
        <div className="space-y-3">
          <LeadSummaryTable
            leads={props.queue.leads}
            expectedLeads={props.weekly?.kpi.total}
            reportId={reportId}
            onMutated={props.onRefreshDashboard}
            awaitingOnly={props.queueFilter === "pending"}
            clearFilterHref={props.queueHref}
            showGroupScope={props.groupScopeVisible ?? true}
            queueLoaded={props.queueLoaded ?? true}
            now={props.now}
          />
          <DashboardReviewIssue ready={props.reviewReady} source={props.reviewSource} />
          <DashboardActivityIssue source={props.activitySource} />
        </div>
      ) : null}
    </DashboardSourceSlot>
  );
}

function DashboardAlertPanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
  const reportId = props.weeklyReport?.reportId;
  return (
    <DashboardSourceSlot
      kind="alert"
      ready={props.queue !== undefined}
      source={props.queueSource}
      title={t("panels.pending")}
    >
      {props.queue && reportId ? (
        <AlertBar
          pendingLeads={props.queue.pendingLeads}
          reportId={reportId}
          ruleId={props.reminderRuleId}
        />
      ) : null}
    </DashboardSourceSlot>
  );
}

function DashboardEscalationPanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
  return (
    <DashboardSourceSlot
      kind="blocked"
      ready={props.weekly !== undefined}
      source={props.weeklySource}
      title={t("panels.escalations")}
    >
      {props.weekly ? (
        <BlockedAtRiskTable
          items={props.weekly.blockedAtRisk}
          expanded={props.risksExpanded}
          onExpandedChange={props.onRisksExpandedChange}
        />
      ) : null}
    </DashboardSourceSlot>
  );
}

function DashboardStaleNotice({
  sources,
  onRetry,
}: {
  readonly sources: readonly DashboardSourceState[];
  readonly onRetry: () => void;
}) {
  const stale = sources.filter((source) => source.isError && source.updatedAt > 0);
  if (stale.length === 0) return null;
  return (
    <StaleDataNotice
      updatedAt={Math.min(...stale.map((source) => source.updatedAt))}
      retrying={stale.some((source) => source.isFetching)}
      onRetry={onRetry}
    />
  );
}

function DashboardPanels(props: DashboardPanelsProps) {
  const timeZone = useOrganizationTimeZone();
  return (
    <div className="flex flex-col gap-6">
      <DashboardKpiPanel {...props} />
      <div className="max-md:order-first">
        <DashboardQueuePanel {...props} />
      </div>
      <DashboardAlertPanel {...props} />
      <ReopenRequestsCard timeZone={timeZone} />
      <DashboardEscalationPanel {...props} />
    </div>
  );
}

function isPanelLoading(ready: boolean, source: DashboardSourceState): boolean {
  return !ready && !source.isError && !source.stalled;
}

// kpi and blocked panels share the same (weekly, weeklySource) readiness
// inputs — see DashboardKpiPanel / DashboardEscalationPanel above — so one
// check covers both; leads has its own (queue, queueSource) pair.
function dashboardIsLoading(panelModel: DashboardPanelsProps): boolean {
  const kpiOrBlockedLoading = isPanelLoading(
    panelModel.weekly !== undefined,
    panelModel.weeklySource,
  );
  const leadsLoading = isPanelLoading(panelModel.queue !== undefined, panelModel.queueSource);
  return kpiOrBlockedLoading || leadsLoading;
}

function resolveDashboardWeekLabel(
  weeklyReport: WeeklyReportReadModel | undefined,
  locale: AppLocale,
): string | null | undefined {
  if (weeklyReport === undefined) return undefined;
  if (locale === "ru") return formatWeekLabel(weeklyReport.periodStart, locale);
  return weeklyReport.weekLabel;
}

export function DashboardContent(props: DashboardContentProps): JSX.Element {
  const locale = useAppLocale();
  const session = useContext(SessionContext);
  const pendingReopenLeadIds = usePendingReopenLeadIds(props.weeklyReport?.reportId);
  const onRisksActivate = (): void => {
    window.requestAnimationFrame(revealEscalationsBlock);
  };
  const hydrated = useHydratedClient();
  const latestUpdatedAt = Math.max(
    props.weeklyState.updatedAt,
    props.reviewState.updatedAt,
    props.activityState.updatedAt,
  );
  const now = !hydrated && latestUpdatedAt > 0 ? new Date(latestUpdatedAt) : new Date();
  const panelModel = dashboardPanelModel({
    props,
    locale,
    now,
    pendingReopenLeadIds,
    groupScopeVisible: groupScopeAvailable(session),
    onRisksActivate,
  });
  const submittedCount = props.weeklyReport?.submissionCount ?? 0;
  const isLoading = dashboardIsLoading(panelModel);
  const resolvedWeekLabel = resolveDashboardWeekLabel(props.weeklyReport, locale);

  return (
    <div className="space-y-6" data-dashboard-loading={isLoading} aria-busy={isLoading}>
      <DashboardHeader weekLabel={resolvedWeekLabel} organizationName={props.organizationName} />
      <DashboardStaleNotice
        sources={[props.weeklyState, props.reviewState, props.activityState]}
        onRetry={props.onRefreshDashboard}
      />
      <DashboardPanels {...panelModel} />
      <DashboardRevokeAllControl
        pending={props.revokeAllPending}
        report={props.weeklyReport}
        submittedCount={submittedCount}
        failure={props.revokeAllFailure}
        onRevokeAll={props.onRevokeAll}
        onClearFailure={props.onClearRevokeAllFailure}
      />
    </div>
  );
}
