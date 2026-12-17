"use client";

import { type QueryKey, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { logClientError } from "../../../../shared/lib/errors/client-error-reporting";
import {
  invalidateLeadForm,
  invalidateLeadHistory,
  invalidateSubmissionDashboard,
} from "../../../../shared/lib/query/cache-keys";
import type {
  TRPCMutationResult,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useDashboardQueryRecovery } from "./use-dashboard-query-recovery";

const ACTIVITY_POLL_INTERVAL_MS = 15_000;

interface DashboardRecoveryQuery {
  readonly data: unknown;
  readonly fetchStatus: string;
  readonly isError: boolean;
  readonly refetch: () => Promise<unknown>;
  readonly status: string;
}

function useQueryRecovery(
  name: "activity" | "review" | "weeklyReport",
  query: DashboardRecoveryQuery,
  queryKey: QueryKey,
) {
  const client = useQueryClient();
  const { refetch } = query;
  const restart = useCallback(async () => {
    const state = client.getQueryState(queryKey);
    // An initial refetch reuses its pending request unless it is cancelled first.
    if (state?.data === undefined && state?.fetchStatus === "fetching") {
      await client.cancelQueries({ queryKey, exact: true });
    }
    return refetch();
  }, [client, queryKey, refetch]);
  return useDashboardQueryRecovery({
    name,
    hasData: query.data !== undefined,
    isError: query.isError,
    status: query.status,
    fetchStatus: query.fetchStatus,
    refetch: restart,
  });
}

function useReviewDashboardQuery() {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const options = useMemo(() => trpc.review.dashboard.queryOptions(), [trpc]);
  const query = useQuery({
    ...options,
    staleTime: 60_000,
  });
  useQueryErrorHandler(query, {
    event: "dashboard.review.load_failed",
    component: "DashboardPage",
    procedure: "review.dashboard",
    toastPrefix: t("actions.loadDashboardFailed"),
  });
  const recovery = useQueryRecovery("review", query, options.queryKey);
  return { query, recovery };
}

function useWeeklyDashboardQuery() {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const options = useMemo(() => trpc.weeklyReport.get.queryOptions({}), [trpc]);
  const query = useQuery({
    ...options,
    staleTime: 60_000,
  });
  useQueryErrorHandler(query, {
    event: "dashboard.weeklyReport.load_failed",
    component: "DashboardPage",
    procedure: "weeklyReport.get",
    context: { reportId: null },
    toastPrefix: t("actions.loadStatusReportFailed"),
  });
  const recovery = useQueryRecovery("weeklyReport", query, options.queryKey);
  return { query, recovery };
}

function useActivityDashboardQuery() {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const options = useMemo(() => trpc.activity.live.queryOptions(), [trpc]);
  const query = useQuery({
    ...options,
    refetchInterval: ACTIVITY_POLL_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });
  useQueryErrorHandler(query, {
    event: "dashboard.activity.load_failed",
    component: "DashboardPage",
    procedure: "activity.live",
    toastPrefix: t("actions.loadFreshnessFailed"),
  });
  const recovery = useQueryRecovery("activity", query, options.queryKey);
  return { query, recovery };
}

function useDashboardQueries() {
  const review = useReviewDashboardQuery();
  const weekly = useWeeklyDashboardQuery();
  const activity = useActivityDashboardQuery();
  const refreshDashboardData = useCallback(async () => {
    // Surface every refetch rejection through the same logClientError seam the
    // query load failures use — a rejected refetch must not be silently dropped.
    const results = await Promise.allSettled([
      review.query.refetch(),
      weekly.query.refetch(),
      activity.query.refetch(),
    ]);
    for (const result of results) {
      if (result.status === "rejected") {
        logClientError("dashboard.refresh_refetch_failed", result.reason, {
          component: "DashboardPage",
        });
      }
    }
  }, [review.query, weekly.query, activity.query]);
  return {
    reviewQ: review.query,
    reviewRecovery: review.recovery,
    weeklyQ: weekly.query,
    weeklyRecovery: weekly.recovery,
    activityQ: activity.query,
    activityRecovery: activity.recovery,
    refreshDashboardData,
  };
}

function useRevokeAllSubmitted() {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.leadForm.revokeAllSubmitted.mutationOptions({
      onSuccess: (result) => {
        toast.success(t("actions.revokeAllSuccess", { count: result.revokedCount }));
        invalidateSubmissionDashboard(queryClient, trpc);
        // Bulk revoke changes the same lead-form and history projections as the
        // per-lead revoke, so refresh those caches too.
        invalidateLeadForm(queryClient, trpc);
        invalidateLeadHistory(queryClient, trpc);
      },
      onError: (error) => toast.error(t("actions.revokeAllFailed", { message: error.message })),
    }),
  );
}

interface DashboardQueryRecoveryState {
  readonly retry: () => void;
  readonly stalled: boolean;
}

interface DashboardDataState {
  readonly reviewQ: TRPCQueryResult<TRPCProxy["review"]["dashboard"]>;
  readonly reviewRecovery: DashboardQueryRecoveryState;
  readonly weeklyQ: TRPCQueryResult<TRPCProxy["weeklyReport"]["get"]>;
  readonly weeklyRecovery: DashboardQueryRecoveryState;
  readonly activityQ: TRPCQueryResult<TRPCProxy["activity"]["live"]>;
  readonly activityRecovery: DashboardQueryRecoveryState;
  readonly refreshDashboardData: () => Promise<void>;
  readonly revokeAllMutation: TRPCMutationResult<TRPCProxy["leadForm"]["revokeAllSubmitted"]>;
}

export function useDashboardData(): DashboardDataState {
  return {
    ...useDashboardQueries(),
    revokeAllMutation: useRevokeAllSubmitted(),
  };
}
