"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { PeriodListItem } from "@weeklyreport/shared";
import { useMemo } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale } from "../../../../i18n/provider";
import { formatPeriodLabel, formatPeriodRange } from "../../../../shared/lib/format/format-date";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

function filterPeriodRows(
  rows: readonly PeriodListItem[],
  search: string,
  locale: AppLocale,
): readonly PeriodListItem[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) =>
    [
      row.weekLabel,
      formatPeriodLabel(row.periodStart, row.periodEnd, locale),
      formatPeriodRange(row.periodStart, row.periodEnd, locale),
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
}

function newestFirst(left: PeriodListItem, right: PeriodListItem): number {
  return right.periodStart.getTime() - left.periodStart.getTime();
}

function sortActiveRows(rows: readonly PeriodListItem[]) {
  return rows.toSorted(
    (left, right) =>
      Number(right.periodState === "open") - Number(left.periodState === "open") ||
      newestFirst(left, right),
  );
}

interface ActiveQueryView {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly refetch: (options?: { cancelRefetch: boolean }) => Promise<unknown>;
}

export interface ArchiveQueryView {
  readonly isFetching: boolean;
  readonly dataUpdatedAt: number;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly isFetchNextPageError: boolean;
  readonly data: unknown;
  readonly fetchNextPage: (options: { cancelRefetch: boolean }) => unknown;
  readonly refetch: (options?: { cancelRefetch: boolean }) => Promise<unknown>;
}

export interface PeriodRowQueries {
  readonly activeQuery: ActiveQueryView;
  readonly archiveQuery: ArchiveQueryView;
  readonly allActiveRows: readonly PeriodListItem[];
  readonly activeRows: readonly PeriodListItem[];
  readonly archiveRows: readonly PeriodListItem[];
  readonly filteredArchiveRows: readonly PeriodListItem[];
}

// Archive section is collapsed by default. The query stays disabled until
// the user opens the section (single round-trip for the active bucket).
// Keyset-paged: the archive grows without bound.
export function usePeriodRows(search: string): PeriodRowQueries {
  const trpc = useTRPC();
  const locale = useAppLocale();

  const activeQuery = useQuery(trpc.admin.listPeriodsByState.queryOptions({ bucket: "active" }));
  const archiveQuery = useInfiniteQuery(
    trpc.admin.listPeriodsByState.infiniteQueryOptions(
      { bucket: "archive" },
      { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
    ),
  );

  const allActiveRows = useMemo(() => activeQuery.data?.periods ?? [], [activeQuery.data]);
  const archiveRows = useMemo(
    () => archiveQuery.data?.pages.flatMap((page) => page.periods) ?? [],
    [archiveQuery.data],
  );
  const activeRows = useMemo(
    () => sortActiveRows(filterPeriodRows(allActiveRows, search, locale)),
    [allActiveRows, search, locale],
  );
  const filteredArchiveRows = useMemo(
    () => filterPeriodRows(archiveRows, search, locale).toSorted(newestFirst),
    [archiveRows, search, locale],
  );

  return { activeQuery, archiveQuery, allActiveRows, activeRows, archiveRows, filteredArchiveRows };
}
