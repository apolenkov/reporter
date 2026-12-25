"use client";

import type {
  ActivityLiveResponse,
  SubmissionDashboardRow,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useAppLocale } from "../../../i18n/provider";
import { useHydratedClient } from "../../../shared/hooks/browser/use-hydrated-client";
import { SessionContext } from "../../../shared/lib/auth/session-provider";
import type { DashboardQueueFilter } from "../../../shared/lib/navigation/dashboard-view-state";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import {
  StaleReadsProvider,
  useStaleReadEntries,
} from "../../../shared/ui/feedback/stale-data/stale-reads-registry";
import {
  dashboardPanelModel,
  groupScopeAvailable,
  revealEscalationsBlock,
  usePendingReopenLeadIds,
} from "./dashboard-parts/dashboard-panel-helpers";
import { DashboardRevokeAllControl } from "./dashboard-revoke-all-control";
import type { DashboardSourceState } from "./dashboard-source-slot/dashboard-source-slot";
import { DashboardPageHeader } from "./week-page/dashboard-page-header";
import { DashboardPanels, type DashboardPanelsProps } from "./week-page/dashboard-panels";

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

function DashboardStaleNotice({
  sources,
  onRetry,
}: {
  readonly sources: readonly DashboardSourceState[];
  readonly onRetry: () => void;
}) {
  const nested = useStaleReadEntries();
  const failed = sources.filter((source) => source.isError && source.updatedAt > 0);
  const stale = [...failed, ...nested];
  if (stale.length === 0) return null;
  return (
    <StaleDataNotice
      updatedAt={Math.min(...stale.map((entry) => entry.updatedAt))}
      retrying={
        failed.some((source) => source.isFetching) || nested.some((entry) => entry.retrying)
      }
      onRetry={() => {
        onRetry();
        for (const entry of nested) entry.retry();
      }}
    />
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

function useDashboardPanelModel(props: DashboardContentProps) {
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
  return { panelModel, now };
}

function DashboardHeading({
  content,
  panelModel,
  now,
}: {
  readonly content: DashboardContentProps;
  readonly panelModel: DashboardPanelsProps;
  readonly now: Date;
}) {
  const kpi = panelModel.weekly?.kpi;
  const deadline = kpi ? { left: kpi.deadlineLabel, moment: kpi.deadlineTime } : undefined;
  return (
    <>
      <DashboardPageHeader
        organizationName={content.organizationName}
        weeklyReport={content.weeklyReport}
        deadline={deadline}
        leads={panelModel.queue?.leads}
        now={now}
      />
      <DashboardStaleNotice
        sources={[content.weeklyState, content.reviewState, content.activityState]}
        onRetry={content.onRefreshDashboard}
      />
    </>
  );
}

export function DashboardContent(props: DashboardContentProps): JSX.Element {
  return (
    <StaleReadsProvider>
      <DashboardReads {...props} />
    </StaleReadsProvider>
  );
}

function DashboardReads(props: DashboardContentProps): JSX.Element {
  const { panelModel, now } = useDashboardPanelModel(props);
  const submittedCount = props.weeklyReport?.submissionCount ?? 0;
  const isLoading = dashboardIsLoading(panelModel);

  return (
    <div
      className="space-y-3 hyphens-auto md:space-y-4"
      data-dashboard-loading={isLoading}
      aria-busy={isLoading}
    >
      <DashboardHeading content={props} panelModel={panelModel} now={now} />
      <DashboardPanels
        model={panelModel}
        queueMenu={
          <DashboardRevokeAllControl
            pending={props.revokeAllPending}
            report={props.weeklyReport}
            submittedCount={submittedCount}
            failure={props.revokeAllFailure}
            onRevokeAll={props.onRevokeAll}
            onClearFailure={props.onClearRevokeAllFailure}
          />
        }
      />
    </div>
  );
}
