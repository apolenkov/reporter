"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { type JSX, useId, useMemo, useState } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
import { matchesActionLogSearch } from "../model/action-log-model";
import type { AdminUserView } from "../model/admin-types/admin-types";
import { ActionLogRow } from "./action-log-row";
import { ActionLogSkeleton } from "./action-log-skeleton";

const PAGE_SIZE = 20;

const COLUMN_SPECS = [
  { key: "colTime", hiddenOnMobile: true },
  { key: "colUser", hiddenOnMobile: false },
  { key: "colProcedure", hiddenOnMobile: false },
  { key: "colStatus", hiddenOnMobile: false },
  { key: "colReference", hiddenOnMobile: true },
  { key: "colDetails", hiddenOnMobile: false },
] as const;

function ActionLogTable({
  rows,
  userNames,
}: {
  readonly rows: readonly AdminActionLogEvent[];
  readonly userNames: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("adminOps");
  const scrollHintId = useId();
  return (
    <div className="space-y-2">
      <p id={scrollHintId} className="text-xs text-[var(--color-muted-foreground)] sm:hidden">
        {t("actionLog.scrollHint")}
      </p>
      <div
        role="region"
        aria-label={t("actionLog.tableAria")}
        aria-describedby={scrollHintId}
        tabIndex={0}
        className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)] shadow-[var(--shadow-card-resting)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        <table className="w-full min-w-[32rem] text-left text-sm sm:min-w-0">
          <thead>
            <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
              {COLUMN_SPECS.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 font-semibold text-[var(--color-foreground)]${col.hiddenOnMobile ? " hidden sm:table-cell" : ""}`}
                >
                  {t(`actionLog.${col.key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ActionLogRow key={row.id} row={row} userName={userNames.get(row.userId)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ActionLogLoadFailed({ error }: { readonly error: unknown }) {
  const t = useTranslations("adminOps");
  return (
    <div
      role="alert"
      className="rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-destructive)] p-4 text-sm text-[var(--color-destructive-foreground)]"
    >
      {t("actionLog.loadFailed", {
        message: error instanceof Error ? error.message : t("actionLog.unknownError"),
      })}
    </div>
  );
}

// An empty log and a search that matched nothing read differently to the admin.
function ActionLogEmpty({ hasLoadedRows }: { readonly hasLoadedRows: boolean }) {
  const t = useTranslations("adminOps");
  return (
    <div className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-8 text-center text-sm text-[var(--color-muted-foreground)]">
      {hasLoadedRows ? t("actionLog.emptySearch") : t("actionLog.empty")}
    </div>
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
      <button
        type="button"
        onClick={onClick}
        disabled={isFetching}
        className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
      >
        {isFetching ? t("actionLog.loading") : t("actionLog.loadMore")}
      </button>
    </div>
  );
}

function useActionLogPagination() {
  const trpc = useTRPC();
  const query = useInfiniteQuery(
    trpc.admin.actionLog.list.infiniteQueryOptions(
      { limit: PAGE_SIZE },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      },
    ),
  );
  useQueryErrorHandler(query, {
    component: "ActionLogTab",
    event: "admin.action_log.list_failed",
    procedure: "admin.actionLog.list",
  });
  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data?.pages],
  );
  return {
    items,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => {
      void query.fetchNextPage({ cancelRefetch: false });
    },
  };
}

function useActionLogRows(
  rows: readonly AdminActionLogEvent[],
  search: string,
  userNames: ReadonlyMap<string, string>,
) {
  const locale = useAppLocale();
  return useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        matchesActionLogSearch(row, search, locale) ||
        (userNames.get(row.userId)?.toLowerCase().includes(needle) ?? false),
    );
  }, [rows, search, userNames, locale]);
}

export function ActionLogTab({
  users,
}: {
  readonly users?: readonly Pick<AdminUserView, "id" | "name">[] | undefined;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const [search, setSearch] = useState("");
  const userNames = useMemo(() => new Map(users?.map((user) => [user.id, user.name])), [users]);
  const pagination = useActionLogPagination();
  const visibleRows = useActionLogRows(pagination.items, search, userNames);
  const loadedCount = pagination.hasNextPage
    ? t("actionLog.loadedCountMore", { count: pagination.items.length })
    : t("actionLog.loadedCount", { count: pagination.items.length });
  const count = search.trim()
    ? t("actionLog.matchesCount", { matches: visibleRows.length, loaded: loadedCount })
    : loadedCount;

  return (
    <div className="space-y-4" data-testid="action-log-tab">
      <TabHeader
        title={t("actionLog.title")}
        description={t("actionLog.description")}
        count={pagination.isLoading ? t("actionLog.loading") : count}
        search={
          <TabSearch
            value={search}
            onChange={setSearch}
            placeholder={t("actionLog.searchPlaceholder")}
            testId="action-log-search"
            ariaLabel={t("actionLog.searchAria")}
          />
        }
      />

      {pagination.isLoading && <ActionLogSkeleton />}

      {pagination.isError && <ActionLogLoadFailed error={pagination.error} />}

      {!pagination.isLoading && !pagination.isError && visibleRows.length === 0 && (
        <ActionLogEmpty hasLoadedRows={pagination.items.length > 0} />
      )}

      {visibleRows.length > 0 && <ActionLogTable rows={visibleRows} userNames={userNames} />}

      {pagination.hasNextPage && (
        <LoadMoreButton
          onClick={pagination.fetchNextPage}
          isFetching={pagination.isFetchingNextPage}
        />
      )}
    </div>
  );
}
