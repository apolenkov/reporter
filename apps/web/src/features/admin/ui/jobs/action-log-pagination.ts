import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { useMemo, useState } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { matchingProcedureCodes } from "../../model/action-log-format";

const PAGE_SIZE = 20;

export interface ActionLogFilters {
  readonly query: string;
  readonly failedOnly: boolean;
}

interface LoadedPages {
  readonly items: readonly AdminActionLogEvent[];
  readonly hasNextPage: boolean;
}

function actionLogQueryInput(filters: ActionLogFilters, locale: ReturnType<typeof useAppLocale>) {
  const query = filters.query.trim();
  const procedureCodes = matchingProcedureCodes(query, locale);
  return {
    limit: PAGE_SIZE,
    ...(query ? { query } : {}),
    ...(procedureCodes.length > 0 ? { procedureCodes } : {}),
    ...(filters.failedOnly ? { failedOnly: true } : {}),
  };
}

// Keeps the last loaded rows on screen while a new query has no data yet.
function useLastLoadedPages(loaded: LoadedPages, hasData: boolean): LoadedPages {
  const [previous, setPrevious] = useState<LoadedPages>({ items: [], hasNextPage: false });
  if (hasData && (previous.items !== loaded.items || previous.hasNextPage !== loaded.hasNextPage)) {
    setPrevious({ items: loaded.items, hasNextPage: loaded.hasNextPage });
  }
  return previous;
}

function useActionLogQuery(filters: ActionLogFilters) {
  const trpc = useTRPC();
  const locale = useAppLocale();
  const result = useInfiniteQuery(
    trpc.admin.actionLog.list.infiniteQueryOptions(actionLogQueryInput(filters, locale), {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      placeholderData: keepPreviousData,
    }),
  );
  useQueryErrorHandler(result, {
    component: "ActionLogTab",
    event: "admin.action_log.list_failed",
    procedure: "admin.actionLog.list",
  });
  return result;
}

export interface ActionLogPagination extends LoadedPages {
  readonly query: ReturnType<typeof useActionLogQuery>;
  readonly isLoading: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
}

export function useActionLogPagination(filters: ActionLogFilters): ActionLogPagination {
  const result = useActionLogQuery(filters);
  const loadedItems = useMemo(
    () => result.data?.pages.flatMap((page) => page.items) ?? [],
    [result.data?.pages],
  );
  const loaded = { items: loadedItems, hasNextPage: result.hasNextPage };
  const previous = useLastLoadedPages(loaded, result.data !== undefined);
  const shown = result.data === undefined ? previous : loaded;
  return {
    items: shown.items,
    query: result,
    isLoading: result.isLoading && previous.items.length === 0,
    hasNextPage: shown.hasNextPage,
    isFetchingNextPage: result.isFetchingNextPage,
    fetchNextPage: () => {
      void result.fetchNextPage({ cancelRefetch: false });
    },
  };
}
