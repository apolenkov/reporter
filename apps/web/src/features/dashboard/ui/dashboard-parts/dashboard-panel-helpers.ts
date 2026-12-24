import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReportProgress } from "@weeklyreport/shared";
import { useEffect, useMemo } from "react";

import type { AppLocale } from "../../../../i18n/config";
import type { SessionState } from "../../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { KpiData } from "../../model/dashboard";
import { mapReviewDashboardData, mapWeeklyDashboardData } from "../../model/dashboard";
import type { DashboardContentProps } from "../dashboard-content";
import type { DashboardPanelsProps } from "../week-page/dashboard-panels";

function applyGroupProgress(kpi: KpiData, progress: ReportProgress | null | undefined): KpiData {
  if (!progress) return { ...kpi, groupScopeVisible: false };
  return {
    ...kpi,
    groupScopeVisible: true,
    groupSubmitted: progress.submitted,
    groupTotal: progress.total,
    groupPendingCount: Math.max(0, progress.total - progress.submitted),
  };
}

export function groupScopeAvailable(session: SessionState | null): boolean {
  if (session === null) return true;
  if (session.isLoading || session.user === null) return false;
  return session.user.role !== "admin" || Boolean(session.user.reportingGroupName);
}

export function revealEscalationsBlock(): void {
  const target = document.getElementById("blocked-at-risk-block");
  if (!(target instanceof HTMLElement)) return;
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "start",
  });
  target.focus({ preventScroll: true });
}

interface PanelModelInput {
  readonly props: DashboardContentProps;
  readonly locale: AppLocale;
  readonly now: Date;
  readonly pendingReopenLeadIds: ReadonlySet<string>;
  readonly groupScopeVisible: boolean;
  readonly onRisksActivate: () => void;
}

function reviewQueue({ props, locale, now, pendingReopenLeadIds }: PanelModelInput) {
  const { activity, review, weeklyReport } = props;
  if (!weeklyReport) return undefined;
  return mapReviewDashboardData({
    weeklyReport,
    locale,
    now,
    ...(review ? { review } : {}),
    ...(activity ? { activity } : {}),
    pendingReopenLeadIds,
  });
}

function weeklyPanel(
  { props: { weeklyReport }, locale, now }: PanelModelInput,
  progress: ReportProgress | null | undefined,
) {
  if (!weeklyReport) return undefined;
  const mapped = mapWeeklyDashboardData({ weeklyReport, locale, now });
  return { ...mapped, kpi: applyGroupProgress(mapped.kpi, progress) };
}

function deadlineReminderRuleId(report: DashboardContentProps["weeklyReport"]): string | null {
  if (report?.periodStatus === "published") return null;
  return report?.activeDeadlineReminderRuleId ?? null;
}

function addressState(props: DashboardContentProps) {
  return {
    queueFilter: props.queueFilter,
    queueHref: props.queueHref,
    risksExpanded: props.risksExpanded,
    risksHref: props.risksHref,
    onRisksExpandedChange: props.onRisksExpandedChange,
  };
}

export function dashboardPanelModel(input: PanelModelInput): DashboardPanelsProps {
  const { props, now, groupScopeVisible, onRisksActivate } = input;
  const { activity, review, weeklyReport, weeklyState } = props;
  const queue = reviewQueue(input);
  const weekly = weeklyPanel(input, groupScopeVisible ? queue?.groupProgress : null);
  return {
    ...addressState(props),
    queue,
    activitySource: props.activityState,
    queueSource: weeklyState,
    reviewReady: review !== undefined,
    // Review failure must surface in the queue panel that consumes it, even
    // while the weekly-backed panels stay available.
    reviewSource: props.reviewState,
    weeklySource: weeklyState,
    weekly,
    weeklyReport,
    reminderRuleId: deadlineReminderRuleId(weeklyReport),
    onRefreshDashboard: props.onRefreshDashboard,
    onRisksActivate,
    groupScopeVisible,
    queueLoaded: review !== undefined && activity !== undefined,
    now,
  };
}

// The largest page the server gives. Its own input keeps the reopen card's paging apart.
const PENDING_REOPEN_PAGES = { status: "pending", limit: 100 } as const;

// Leads asking to reopen the open week: a publish leaves older requests pending.
export function usePendingReopenLeadIds(reportId: string | undefined): ReadonlySet<string> {
  const trpc = useTRPC();
  const query = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(PENDING_REOPEN_PAGES, {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  );
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (!hasNextPage || isFetching || isError) return;
    void fetchNextPage().catch(() => undefined);
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
  const pages = query.data?.pages;
  return useMemo(() => {
    const requests = pages?.flatMap((page) => page.items) ?? [];
    const open = requests.filter((request) => request.report.id === reportId);
    return new Set(open.map((request) => request.requestedBy.id));
  }, [pages, reportId]);
}
