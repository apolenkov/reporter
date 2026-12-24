import {
  type QueryClient,
  type QueryKey,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useState } from "react";

import { useQueryErrorHandler } from "../../../../../shared/hooks/query/use-query-error-handler";
import { useWasQueryHydratedThisNavigation } from "../../../../../shared/lib/query/server-hydration-boundary";
import type {
  TRPCProcedureOutput,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../../shared/lib/trpc/trpc-context";
import type { buildWeeklyReportPageView } from "../weekly-report-page-view/weekly-report-page-view";

type ReportProcedure = TRPCProxy["weeklyReport"]["get"];

export interface WeeklyReportQueryState {
  readonly weeklyQ: UseQueryResult<
    TRPCProcedureOutput<ReportProcedure>,
    TRPCQueryResult<ReportProcedure>["error"]
  >;
  readonly reportData: ReportData | undefined;
  readonly hydratedOnMount: boolean;
}

export type ReportData = Parameters<typeof buildWeeklyReportPageView>[0];

function useHydratedOnMount(queryClient: QueryClient, queryKey: QueryKey): boolean {
  const queryKeyId = JSON.stringify(queryKey);
  const hydratedNow = useWasQueryHydratedThisNavigation(queryClient, queryKey);
  const [hydration] = useState(() => ({ queryKey: queryKeyId, hydrated: hydratedNow }));
  return hydration.queryKey === queryKeyId && hydration.hydrated;
}

// Scope to reportId when given; otherwise the session's active period.
export function useWeeklyReportQuery(
  reportId: string | undefined,
  focusedAuthorId: string | null,
): WeeklyReportQueryState {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.weeklyReport.get.queryOptions(reportId ? { reportId } : {});
  const hydratedOnMount = useHydratedOnMount(queryClient, options.queryKey);
  const weeklyQ = useQuery({
    ...options,
    // The active-period alias can change while its cached report remains fresh;
    // fresh server data for this navigation already answers that question.
    ...(reportId || hydratedOnMount ? {} : { staleTime: 0 }),
  });
  useQueryErrorHandler(weeklyQ, {
    event: "weeklyReport.get.load_failed",
    component: "WeeklyReportPage",
    procedure: "weeklyReport.get",
    context: { reportId: reportId ?? null, authorId: focusedAuthorId },
  });
  // `reportData` narrows off `no-period` / undefined so every downstream
  // consumer sees only loaded, active report data.
  const reportData = weeklyQ.data && weeklyQ.data.status !== "no-period" ? weeklyQ.data : undefined;
  return { weeklyQ, reportData, hydratedOnMount };
}

// Only an answer fresh enough for this navigation may pin the URL.
export function freshActiveReportId({
  weeklyQ,
  hydratedOnMount,
}: WeeklyReportQueryState): string | null {
  const fresh = weeklyQ.isFetchedAfterMount || hydratedOnMount;
  if (!fresh || !weeklyQ.isSuccess || weeklyQ.isFetching) return null;
  return weeklyQ.data.status === "active" ? weeklyQ.data.reportId : null;
}
