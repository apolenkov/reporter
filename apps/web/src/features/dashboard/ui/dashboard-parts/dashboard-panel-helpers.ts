import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReportProgress } from "@weeklyreport/shared";
import { useMemo } from "react";

import type { AppLocale } from "../../../../i18n/config";
import type { SessionState } from "../../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { KpiData } from "../../model/dashboard";
import { mapReviewDashboardData, mapWeeklyDashboardData } from "../../model/dashboard";
import type { DashboardContentProps, DashboardPanelsProps } from "../dashboard-content";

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

export function dashboardPanelModel({
  props,
  locale,
  pendingReopenLeadIds,
  groupScopeVisible,
  onRisksActivate,
}: {
  readonly props: DashboardContentProps;
  readonly locale: AppLocale;
  readonly pendingReopenLeadIds: ReadonlySet<string>;
  readonly groupScopeVisible: boolean;
  readonly onRisksActivate: () => void;
}): DashboardPanelsProps {
  const { activity, review, weeklyReport, weeklyState } = props;
  const queue = weeklyReport
    ? mapReviewDashboardData({
        weeklyReport,
        locale,
        ...(review ? { review } : {}),
        ...(activity ? { activity } : {}),
        pendingReopenLeadIds,
      })
    : undefined;
  const mappedWeekly = weeklyReport ? mapWeeklyDashboardData({ weeklyReport, locale }) : undefined;
  const groupProgress = groupScopeVisible ? queue?.groupProgress : null;
  const weekly = mappedWeekly
    ? { ...mappedWeekly, kpi: applyGroupProgress(mappedWeekly.kpi, groupProgress) }
    : undefined;
  return {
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
    reminderRuleId:
      weeklyReport?.periodStatus === "published"
        ? null
        : (weeklyReport?.activeDeadlineReminderRuleId ?? null),
    onRefreshDashboard: props.onRefreshDashboard,
    queueFilter: props.queueFilter,
    queueHref: props.queueHref,
    risksExpanded: props.risksExpanded,
    risksHref: props.risksHref,
    onRisksExpandedChange: props.onRisksExpandedChange,
    onRisksActivate,
    groupScopeVisible,
    queueLoaded: review !== undefined && activity !== undefined,
  };
}

export function usePendingReopenLeadIds(): ReadonlySet<string> {
  const trpc = useTRPC();
  const query = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(
      { status: "pending" },
      { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
    ),
  );
  const pages = query.data?.pages;
  return useMemo(
    () => new Set(pages?.flatMap((page) => page.items.map((item) => item.requestedBy.id)) ?? []),
    [pages],
  );
}
