"use client";

import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Table, TableHead, TableHeader, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { Switch } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { LoadProblem } from "../../../shared/ui/feedback/stale-data/load-problem";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
import type { ActionPeriod, AdminUserView } from "../model/admin-types/admin-types";
import { ActionLogCard, ActionLogRow } from "./action-log-row";
import { ActionLogSkeleton } from "./action-log-skeleton";
import {
  type ActionLogFilterState,
  useActionLogFilters,
  useDebouncedSearch,
  useNarrowScreen,
} from "./jobs/action-log-filters";
import { type ActionLogPagination, useActionLogPagination } from "./jobs/action-log-pagination";
import { useActionTarget } from "./jobs/use-action-target";

const MAX_SEARCH_LENGTH = 100;
const COLUMN_KEYS = ["colTime", "colUser", "colProcedure", "colStatus", "colDetails"] as const;

function ActionLogTableHead() {
  const t = useTranslations("adminOps");
  return (
    <TableHeader>
      <TableRow>
        {COLUMN_KEYS.map((key) => (
          <TableHead key={key} stickyEnd={key === "colDetails"}>
            {t(`actionLog.${key}`)}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

function ActionLogTable({ rows, userNames, targetLabel, timeZone }: ActionLogRowsProps) {
  const t = useTranslations("adminOps");
  return (
    <Table label={t("actionLog.tableAria")}>
      <caption className="sr-only">{t("actionLog.caption")}</caption>
      <ActionLogTableHead />
      <tbody>
        {rows.map((row) => (
          <ActionLogRow
            key={row.id}
            row={row}
            userName={userNames && (userNames.get(row.userId) ?? null)}
            targetLabel={targetLabel(row)}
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
      <Button
        type="button"
        variant="outline"
        onClick={onClick}
        busy={isFetching}
        pendingLabel={t("actionLog.loading")}
      >
        {t("actionLog.loadMore")}
      </Button>
    </div>
  );
}

function FailedOnlySwitch({ filterState }: { readonly filterState: ActionLogFilterState }) {
  const t = useTranslations("adminOps");
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--color-foreground)]">
      <Switch
        checked={filterState.filters.failedOnly}
        onCheckedChange={filterState.setFailedOnly}
        aria-label={t("actionLog.failedOnly")}
        data-testid="action-log-failed-only"
      />
      {t("actionLog.failedOnly")}
    </label>
  );
}

function ActionLogSearch({
  filterState,
  queryInput,
  setQueryInput,
}: {
  readonly filterState: ActionLogFilterState;
  readonly queryInput: string;
  readonly setQueryInput: (query: string) => void;
}) {
  const t = useTranslations("adminOps");
  return (
    <>
      <FailedOnlySwitch filterState={filterState} />
      <TabSearch
        value={queryInput}
        onChange={setQueryInput}
        placeholder={t("actionLog.searchPlaceholder")}
        testId="action-log-search"
        ariaLabel={t("actionLog.searchAria")}
        maxLength={MAX_SEARCH_LENGTH}
      />
    </>
  );
}

interface ActionLogRowsProps {
  readonly targetLabel: ReturnType<typeof useActionTarget>;
  readonly rows: readonly AdminActionLogEvent[];
  readonly userNames: ReadonlyMap<string, string> | undefined;
  readonly timeZone: string;
}

function ActionLogCards({ rows, userNames, targetLabel, timeZone }: ActionLogRowsProps) {
  const t = useTranslations("adminOps");
  return (
    <ul aria-label={t("actionLog.cardsAria")} className="space-y-2">
      {rows.map((row) => (
        <ActionLogCard
          key={row.id}
          row={row}
          userName={userNames && (userNames.get(row.userId) ?? null)}
          targetLabel={targetLabel(row)}
          timeZone={timeZone}
        />
      ))}
    </ul>
  );
}

function ActionLogResults({
  pagination,
  narrow,
  userNames,
  targetLabel,
  timeZone,
}: {
  readonly pagination: ActionLogPagination;
  readonly narrow: boolean;
  readonly targetLabel: ActionLogRowsProps["targetLabel"];
  readonly userNames: ActionLogRowsProps["userNames"];
  readonly timeZone: string;
}) {
  if (pagination.items.length === 0) return null;
  const Rows = narrow ? ActionLogCards : ActionLogTable;
  return (
    <Rows
      rows={pagination.items}
      targetLabel={targetLabel}
      userNames={userNames}
      timeZone={timeZone}
    />
  );
}

function ActionLogHeader(
  props: Parameters<typeof ActionLogSearch>[0] & { readonly pagination: ActionLogPagination },
) {
  const { pagination } = props;
  const t = useTranslations("adminOps");
  const loadedCount = pagination.hasNextPage
    ? t("actionLog.loadedCountMore", { count: pagination.items.length })
    : t("actionLog.loadedCount", { count: pagination.items.length });
  return (
    <TabHeader
      title={t("actionLog.title")}
      description={t("actionLog.description")}
      count={pagination.isLoading ? t("actionLog.loading") : loadedCount}
      search={<ActionLogSearch {...props} />}
    />
  );
}

function useActionLogTabState(users: readonly Pick<AdminUserView, "id" | "name">[] | undefined) {
  // Stays undefined until the directory loads: absent is not the same as deleted.
  const userNames = useMemo(() => users && new Map(users.map((u) => [u.id, u.name])), [users]);
  const filterState = useActionLogFilters();
  const [queryInput, setQueryInput] = useDebouncedSearch(
    filterState.filters.query,
    filterState.setQuery,
  );
  const pagination = useActionLogPagination(filterState.filters);
  const narrow = useNarrowScreen();
  return { userNames, filterState, queryInput, setQueryInput, pagination, narrow };
}

function ActionLogStatus({
  pagination,
  filterState,
}: {
  readonly pagination: ActionLogPagination;
  readonly filterState: ActionLogFilterState;
}) {
  const t = useTranslations("adminOps");
  const hasFilters = filterState.filters.query.trim() !== "" || filterState.filters.failedOnly;
  return (
    <>
      {pagination.isLoading && <ActionLogSkeleton />}
      <LoadProblem query={pagination.query} title={t("actionLog.loadFailed")} />
      {pagination.query.data !== undefined && pagination.items.length === 0 && (
        <ActionLogEmpty hasFilters={hasFilters} onReset={filterState.reset} />
      )}
    </>
  );
}

export function ActionLogTab({
  periods,
  users,
  timeZone,
}: {
  readonly periods?: readonly ActionPeriod[] | undefined;
  readonly users?: readonly Pick<AdminUserView, "id" | "name">[] | undefined;
  readonly timeZone: string;
}): JSX.Element {
  const state = useActionLogTabState(users);
  const targetLabel = useActionTarget(state.userNames, periods);
  const { pagination } = state;
  return (
    <div className="space-y-4" data-testid="action-log-tab">
      <ActionLogHeader {...state} />
      <ActionLogStatus {...state} />
      <ActionLogResults targetLabel={targetLabel} {...state} timeZone={timeZone} />
      {pagination.hasNextPage && (
        <LoadMoreButton
          onClick={pagination.fetchNextPage}
          isFetching={pagination.isFetchingNextPage}
        />
      )}
    </div>
  );
}
