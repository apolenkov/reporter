"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  type CompiledHistoryResult,
  countCompletedWeekStreak,
  type Role,
} from "@weeklyreport/shared";
import { useEffect, useMemo, useState } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import {
  isHeadLike,
  isLead as isLeadRole,
  isViewer,
} from "../../../../shared/lib/auth/role-predicates";
import type { TRPCProcedureOutput, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import {
  type HistoryEntry,
  mapCompiledHistoryEntries,
  mapHistoryEntries,
} from "../../../report-sections";

export interface HistoryView {
  readonly isLead: boolean;
  readonly entries: readonly HistoryEntry[];
  readonly archiveCount: number;
  // Completed calendar weeks in a row, archived ones included.
  readonly streak: number;
  readonly truncated: boolean;
  readonly isLoading: boolean;
  readonly failure: {
    // Set when the list is complete and only a refresh of it failed: when it was loaded.
    readonly staleSince: number | null;
    readonly isRetrying: boolean;
    readonly retry: () => void;
  } | null;
  readonly includeArchive: boolean;
  readonly setIncludeArchive: (nextValue: boolean) => void;
}

function useLeadHistoryQuery(isLead: boolean) {
  const trpc = useTRPC();
  const historyQ = useInfiniteQuery({
    ...trpc.reports.myHistory.infiniteQueryOptions(
      { limit: 50 },
      { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
    ),
    enabled: isLead,
  });

  const { hasNextPage, isError, isFetching, fetchNextPage } = historyQ;
  useEffect(() => {
    if (isLead && hasNextPage && !isError && !isFetching) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [hasNextPage, isError, isFetching, fetchNextPage, isLead]);
  return historyQ;
}

function useCompiledHistoryQuery(usesCompiledHistory: boolean) {
  const trpc = useTRPC();
  // History defaults to the current (non-archived) view for every role; the
  // archive toggle is local state only, never derived from the URL.
  const [includeArchive, setArchiveScope] = useState(false);
  const [previousCompiledData, setPreviousCompiledData] = useState<CompiledHistoryResult>();

  const compiledHistoryQ = useQuery({
    ...trpc.reports.compiledHistory.queryOptions({ includeArchive }),
    enabled: usesCompiledHistory,
    placeholderData: (previousData) => previousData ?? previousCompiledData,
  });
  // Query placeholders disappear on failure; keep the displayed result across
  // archive scope changes until that scope returns its own data.
  const compiledData = compiledHistoryQ.data ?? previousCompiledData;
  const setIncludeArchive = (nextValue: boolean) => {
    setPreviousCompiledData(compiledData);
    setArchiveScope(nextValue);
  };
  return { includeArchive, setIncludeArchive, compiledHistoryQ, compiledData };
}

function useHistoryQueryState(role: Role | null) {
  const isLead = isLeadRole(role);
  const usesCompiledHistory = isHeadLike(role) || isViewer(role);
  const historyQ = useLeadHistoryQuery(isLead);
  const compiled = useCompiledHistoryQuery(usesCompiledHistory);

  return { isLead, usesCompiledHistory, historyQ, ...compiled };
}

function historyIsLoading(
  {
    isLead,
    usesCompiledHistory,
  }: { readonly isLead: boolean; readonly usesCompiledHistory: boolean },
  historyQ: { readonly isLoading: boolean },
  compiledHistoryQ: { readonly isLoading: boolean },
): boolean {
  if (isLead) return historyQ.isLoading;
  if (usesCompiledHistory) return compiledHistoryQ.isLoading;
  return false;
}

// A lead list with pages still to come is partial; rows kept from another archive scope are not
// the data of this one. Only a complete list of this scope is merely out of date.
function historyFailure(
  query: {
    readonly isError: boolean;
    readonly isFetching: boolean;
    readonly data: unknown;
    readonly dataUpdatedAt: number;
    readonly refetch: (options: { cancelRefetch: boolean }) => unknown;
  },
  // The paged list of a lead; the compiled history arrives whole.
  pages: ReturnType<typeof useHistoryQueryState>["historyQ"] | null,
): HistoryView["failure"] {
  if (!query.isError) return null;
  const partial = pages !== null && (pages.isFetchNextPageError || pages.hasNextPage);
  return {
    staleSince: query.data === undefined || partial ? null : query.dataUpdatedAt,
    isRetrying: query.isFetching,
    retry: () => {
      if (pages?.isFetchNextPageError) {
        void pages.fetchNextPage({ cancelRefetch: false });
      } else {
        void query.refetch({ cancelRefetch: false });
      }
    },
  };
}

interface HistoryClock {
  readonly now: Date;
  readonly locale: ReturnType<typeof useAppLocale>;
}

interface HistoryFigures {
  readonly entries: readonly HistoryEntry[];
  readonly archiveCount: number;
  readonly streak: number;
}

interface LeadHistorySource {
  readonly isLead: boolean;
  readonly includeArchive: boolean;
  readonly pages: readonly TRPCProcedureOutput<TRPCProxy["reports"]["myHistory"]>[] | undefined;
}

function useLeadHistoryFigures(
  { isLead, includeArchive, pages }: LeadHistorySource,
  { now, locale }: HistoryClock,
): HistoryFigures {
  const { allEntries, leadStreak } = useMemo(() => {
    const history = isLead ? (pages?.flatMap((page) => page.items) ?? []) : [];
    return {
      allEntries: mapHistoryEntries(history, now, {
        locale,
        timeZone: pages?.[0]?.organizationTimeZone,
      }),
      leadStreak: countCompletedWeekStreak(
        history.map(({ periodStart, periodEnd, sectionStatus, reopened }) => ({
          periodStart,
          periodEnd,
          completed: sectionStatus === "submitted" && !reopened,
        })),
      ),
    };
  }, [pages, isLead, locale, now]);

  // Personal archive filtering applies locally. Compiled rows follow the server
  // scope, retaining the previous result while that scope loads or fails.
  const entries = includeArchive ? allEntries : allEntries.filter((entry) => !entry.archived);
  const archiveCount = allEntries.filter((entry) => entry.archived).length;
  return { entries, archiveCount, streak: leadStreak };
}

function useCompiledFigures(
  compiledData: CompiledHistoryResult | undefined,
  { now, locale }: HistoryClock,
): HistoryFigures {
  const entries = useMemo(
    () =>
      mapCompiledHistoryEntries(compiledData?.entries ?? [], now, {
        locale,
        timeZone: compiledData?.organizationTimeZone,
      }),
    [compiledData?.entries, compiledData?.organizationTimeZone, locale, now],
  );
  return {
    entries,
    archiveCount: compiledData?.archiveCount ?? 0,
    streak: compiledData?.completedStreak ?? 0,
  };
}

// Relative labels use the query's own update time, so the hydrated server
// and client renders read the same clock.
function useHistoryClock(dataUpdatedAt: number): HistoryClock {
  const locale = useAppLocale();
  const now = useMemo(
    () => (dataUpdatedAt > 0 ? new Date(dataUpdatedAt) : new Date()),
    [dataUpdatedAt],
  );
  return { now, locale };
}

// Role selection also applies to cached data from disabled queries.
export function useHistoryData(role: Role | null): HistoryView {
  const state = useHistoryQueryState(role);
  const { isLead, usesCompiledHistory, historyQ, compiledHistoryQ, includeArchive } = state;
  const clock = useHistoryClock(isLead ? historyQ.dataUpdatedAt : compiledHistoryQ.dataUpdatedAt);
  const lead = useLeadHistoryFigures(
    { isLead, includeArchive, pages: historyQ.data?.pages },
    clock,
  );
  const compiledData = usesCompiledHistory ? state.compiledData : undefined;
  const compiled = useCompiledFigures(compiledData, clock);
  const leadFailure = isLead ? historyFailure(historyQ, historyQ) : null;
  const failure = usesCompiledHistory ? historyFailure(compiledHistoryQ, null) : leadFailure;

  return {
    isLead,
    ...(isLead ? lead : compiled),
    truncated: compiledData?.truncated === true,
    failure,
    isLoading: historyIsLoading(state, historyQ, compiledHistoryQ),
    includeArchive,
    setIncludeArchive: state.setIncludeArchive,
  };
}
