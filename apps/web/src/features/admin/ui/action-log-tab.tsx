"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Table, TableHead, TableHeader, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { Switch } from "@weeklyreport/ui/components/ui/forms/controls";
import {
  type JSX,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useUrlFilters } from "../../../shared/lib/navigation/use-url-filters";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { LoadProblem } from "../../../shared/ui/feedback/stale-data/load-problem";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
import { matchingProcedureCodes } from "../model/action-log-format";
import type { AdminUserView } from "../model/admin-types/admin-types";
import { ActionLogCard, ActionLogRow } from "./action-log-row";
import { ActionLogSkeleton } from "./action-log-skeleton";

const PAGE_SIZE = 20;
const NARROW_MEDIA_QUERY = "(width < 40rem)";
const FAILED_ONLY = "1";
const ACTION_LOG_URL_FIELDS = [
  { name: "query", param: "actionQuery", fallback: "" },
  { name: "failed", param: "actionFailed", fallback: "", allowedValues: [FAILED_ONLY] },
] as const;
const SEARCH_DEBOUNCE_MS = 300;
const MAX_SEARCH_LENGTH = 100;
const COLUMN_KEYS = ["colTime", "colUser", "colProcedure", "colStatus", "colDetails"] as const;

interface ActionLogFilters {
  readonly query: string;
  readonly failedOnly: boolean;
}

function subscribeNarrow(change: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const media = window.matchMedia(NARROW_MEDIA_QUERY);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}

function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW_MEDIA_QUERY).matches,
    () => false,
  );
}

function useActionLogFilters() {
  const url = useUrlFilters(ACTION_LOG_URL_FIELDS);
  const filters: ActionLogFilters = {
    query: url.values.query,
    failedOnly: url.values.failed === FAILED_ONLY,
  };
  return {
    filters,
    setQuery: (query: string) => {
      url.setFilter("query", query.trim() ? query : "");
    },
    setFailedOnly: (failedOnly: boolean) => {
      url.setFilter("failed", failedOnly ? FAILED_ONLY : "");
    },
    reset: url.resetFilters,
  };
}

function useDebouncedSearch(appliedQuery: string, applyQuery: (query: string) => void) {
  const [state, setState] = useState({ applied: appliedQuery, input: appliedQuery });
  if (state.applied !== appliedQuery) setState({ applied: appliedQuery, input: appliedQuery });
  const input = state.applied === appliedQuery ? state.input : appliedQuery;
  const applyLatest = useEffectEvent((query: string) => {
    applyQuery(query);
  });
  useEffect(() => {
    if (input === appliedQuery) return;
    const timer = window.setTimeout(() => {
      applyLatest(input);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [appliedQuery, input]);
  return [
    input,
    (query: string) => {
      setState({ applied: state.applied, input: query });
    },
  ] as const;
}

function ActionLogTable({
  rows,
  userNames,
  timeZone,
}: {
  readonly rows: readonly AdminActionLogEvent[];
  readonly userNames: ReadonlyMap<string, string> | undefined;
  readonly timeZone: string;
}) {
  const t = useTranslations("adminOps");
  return (
    <Table label={t("actionLog.tableAria")}>
      <caption className="sr-only">{t("actionLog.caption")}</caption>
      <TableHeader>
        <TableRow>
          {COLUMN_KEYS.map((key) => (
            <TableHead key={key} stickyEnd={key === "colDetails"}>
              {t(`actionLog.${key}`)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <tbody>
        {rows.map((row) => (
          <ActionLogRow
            key={row.id}
            row={row}
            userName={userNames && (userNames.get(row.userId) ?? null)}
            timeZone={timeZone}
          />
        ))}
      </tbody>
    </Table>
  );
}

function ActionLogEmpty({
  hasFilters,
  onReset,
}: {
  readonly hasFilters: boolean;
  readonly onReset: () => void;
}) {
  const t = useTranslations("adminOps");
  return (
    <EmptyState
      title={hasFilters ? t("actionLog.emptySearch") : t("actionLog.empty")}
      {...(hasFilters
        ? {
            action: (
              <Button type="button" variant="outline" onClick={onReset}>
                {t("actionLog.resetFilters")}
              </Button>
            ),
          }
        : {})}
    />
  );
}

function LoadMoreButton({
  onClick,
  isFetching,
}: {
  readonly onClick: () => void;
  readonly isFetching: boolean;
}) {
  const t = useTranslations("adminOps");
  return (
    <div className="flex justify-center">
      <Button type="button" variant="outline" onClick={onClick} busy={isFetching}>
        {isFetching ? t("actionLog.loading") : t("actionLog.loadMore")}
      </Button>
    </div>
  );
}

function useActionLogPagination(filters: ActionLogFilters) {
  const trpc = useTRPC();
  const locale = useAppLocale();
  const query = filters.query.trim();
  const procedureCodes = matchingProcedureCodes(query, locale);
  const queryInput = {
    limit: PAGE_SIZE,
    ...(query ? { query } : {}),
    ...(procedureCodes.length > 0 ? { procedureCodes } : {}),
    ...(filters.failedOnly ? { failedOnly: true } : {}),
  };
  const result = useInfiniteQuery(
    trpc.admin.actionLog.list.infiniteQueryOptions(queryInput, {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      placeholderData: keepPreviousData,
    }),
  );
  useQueryErrorHandler(result, {
    component: "ActionLogTab",
    event: "admin.action_log.list_failed",
    procedure: "admin.actionLog.list",
  });
  const loadedItems = useMemo(
    () => result.data?.pages.flatMap((page) => page.items) ?? [],
    [result.data?.pages],
  );
  const [previous, setPrevious] = useState<{
    readonly items: readonly AdminActionLogEvent[];
    readonly hasNextPage: boolean;
  }>({ items: [], hasNextPage: false });
  if (
    result.data !== undefined &&
    (previous.items !== loadedItems || previous.hasNextPage !== result.hasNextPage)
  ) {
    setPrevious({ items: loadedItems, hasNextPage: result.hasNextPage });
  }
  const showingPrevious = result.data === undefined;
  return {
    items: showingPrevious ? previous.items : loadedItems,
    query: result,
    isLoading: result.isLoading && previous.items.length === 0,
    hasNextPage: showingPrevious ? previous.hasNextPage : result.hasNextPage,
    isFetchingNextPage: result.isFetchingNextPage,
    fetchNextPage: () => {
      void result.fetchNextPage({ cancelRefetch: false });
    },
  };
}

export function ActionLogTab({
  users,
  timeZone,
}: {
  readonly users?: readonly Pick<AdminUserView, "id" | "name">[] | undefined;
  readonly timeZone: string;
}): JSX.Element {
  const t = useTranslations("adminOps");
  // Stays undefined until the directory loads: absent is not the same as deleted.
  const userNames = useMemo(() => users && new Map(users.map((u) => [u.id, u.name])), [users]);
  const filterState = useActionLogFilters();
  const [queryInput, setQueryInput] = useDebouncedSearch(
    filterState.filters.query,
    filterState.setQuery,
  );
  const pagination = useActionLogPagination(filterState.filters);
  const narrow = useNarrowScreen();
  const loadedCount = pagination.hasNextPage
    ? t("actionLog.loadedCountMore", { count: pagination.items.length })
    : t("actionLog.loadedCount", { count: pagination.items.length });
  const hasFilters = filterState.filters.query.trim() !== "" || filterState.filters.failedOnly;

  return (
    <div className="space-y-4" data-testid="action-log-tab">
      <TabHeader
        title={t("actionLog.title")}
        description={t("actionLog.description")}
        count={pagination.isLoading ? t("actionLog.loading") : loadedCount}
        search={
          <>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--color-foreground)]">
              <Switch
                checked={filterState.filters.failedOnly}
                onCheckedChange={filterState.setFailedOnly}
                aria-label={t("actionLog.failedOnly")}
                data-testid="action-log-failed-only"
              />
              {t("actionLog.failedOnly")}
            </label>
            <TabSearch
              value={queryInput}
              onChange={setQueryInput}
              placeholder={t("actionLog.searchPlaceholder")}
              testId="action-log-search"
              ariaLabel={t("actionLog.searchAria")}
              maxLength={MAX_SEARCH_LENGTH}
            />
          </>
        }
      />

      {pagination.isLoading && <ActionLogSkeleton />}

      <LoadProblem query={pagination.query} title={t("actionLog.loadFailed")} />

      {pagination.query.data !== undefined && pagination.items.length === 0 && (
        <ActionLogEmpty hasFilters={hasFilters} onReset={filterState.reset} />
      )}

      {pagination.items.length > 0 &&
        (narrow ? (
          <ul aria-label={t("actionLog.cardsAria")} className="space-y-2">
            {pagination.items.map((row) => (
              <ActionLogCard
                key={row.id}
                row={row}
                userName={userNames && (userNames.get(row.userId) ?? null)}
                timeZone={timeZone}
              />
            ))}
          </ul>
        ) : (
          <ActionLogTable rows={pagination.items} userNames={userNames} timeZone={timeZone} />
        ))}

      {pagination.hasNextPage && (
        <LoadMoreButton
          onClick={pagination.fetchNextPage}
          isFetching={pagination.isFetchingNextPage}
        />
      )}
    </div>
  );
}
