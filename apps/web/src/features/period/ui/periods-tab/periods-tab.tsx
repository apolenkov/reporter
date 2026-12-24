"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { PeriodListItem } from "@weeklyreport/shared";
import { type JSX, useMemo, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodLabel, formatPeriodRange } from "../../../../shared/lib/format/format-date";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { TabHeader, TabPrimaryButton, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import {
  type PeriodMutations,
  usePeriodMutations,
} from "../../model/use-lead-form-fill-from/use-period-mutations";
import { type PeriodDialogState, usePeriodDialogState } from "../dialogs/use-period-dialog-state";
import type { PeriodActionHandlers } from "../periods-action-icon-row/periods-action-icon-row";
import { PeriodsActiveSection } from "../periods-action-icon-row/periods-active-section";
import { PeriodsArchiveSection } from "../periods-action-icon-row/periods-archive-section";
import { PeriodsTabDialogs } from "../periods-action-icon-row/periods-tab-dialogs";
import { PlusIcon } from "../periods-action-icon-row/periods-tab-icons";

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

function sortActiveRows(rows: readonly PeriodListItem[]) {
  return [...rows].sort(
    (left, right) => Number(right.periodState === "open") - Number(left.periodState === "open"),
  );
}

interface ActiveQueryView {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly refetch: () => Promise<unknown>;
}

interface ArchiveQueryView {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly isFetchNextPageError: boolean;
  readonly data: unknown;
  readonly fetchNextPage: (options: { cancelRefetch: boolean }) => unknown;
  readonly refetch: () => Promise<unknown>;
}

interface PeriodRowQueries {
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
function usePeriodRows(search: string) {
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
    () => filterPeriodRows(archiveRows, search, locale),
    [archiveRows, search, locale],
  );

  return { activeQuery, archiveQuery, allActiveRows, activeRows, archiveRows, filteredArchiveRows };
}

function buildRowActions(mutations: PeriodMutations, dialogs: PeriodDialogState) {
  return {
    // Opening a confirmation forgets the reason its previous attempt failed.
    onPublish: (row: PeriodListItem, trigger?: HTMLElement | null) => {
      mutations.publishMut.reset();
      dialogs.requestPublish(row, trigger);
    },
    onReopen: (row: PeriodListItem, trigger?: HTMLElement | null) => {
      mutations.reopenMut.reset();
      dialogs.requestReopen(row, trigger);
    },
    onArchive: (row: PeriodListItem, trigger?: HTMLElement | null) => {
      mutations.archiveMut.reset();
      dialogs.requestArchive(row, trigger);
    },
    onUnarchive: (row: PeriodListItem) => mutations.unarchiveMut.mutate({ periodId: row.id }),
    onDelete: dialogs.requestDelete,
    onEdit: dialogs.openEdit,
  };
}

interface PeriodsTabSearchProps {
  readonly search: string;
  readonly onSearchChange: (next: string) => void;
}

function PeriodsTabSearch(props: PeriodsTabSearchProps) {
  const t = useTranslations("adminPeriod");
  return (
    <TabSearch
      value={props.search}
      onChange={props.onSearchChange}
      placeholder={t("tab.searchPlaceholder")}
      testId="periods-search"
      ariaLabel={t("tab.searchAria")}
    />
  );
}

interface PeriodsTabNewButtonProps {
  readonly onNewPeriod: () => void;
}

function PeriodsTabNewButton(props: PeriodsTabNewButtonProps) {
  const t = useTranslations("adminPeriod");
  return (
    <TabPrimaryButton
      label={t("tab.newPeriod")}
      ariaLabel={t("tab.newPeriod")}
      icon={<PlusIcon />}
      onClick={props.onNewPeriod}
      testId="periods-new-button"
      className="max-lg:min-h-(--touch-target-min)"
    />
  );
}

interface PeriodsTabHeaderProps {
  readonly activeCount: number;
  readonly search: string;
  readonly onSearchChange: (next: string) => void;
  readonly onNewPeriod: () => void;
}

function PeriodsTabHeader(props: PeriodsTabHeaderProps) {
  const t = useTranslations("adminPeriod");
  return (
    <TabHeader
      title={t("tab.title")}
      description={t("tab.description")}
      count={t("tab.activeCount", { count: props.activeCount })}
      search={<PeriodsTabSearch search={props.search} onSearchChange={props.onSearchChange} />}
      actions={<PeriodsTabNewButton onNewPeriod={props.onNewPeriod} />}
    />
  );
}

interface PeriodsTabProps {
  /** The organization's zone: deadlines are entered and shown on its clock. */
  readonly timeZone: string;
}

interface PeriodsTabModel {
  readonly timeZone: string;
  readonly showArchive: boolean;
  readonly onToggleArchive: () => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly dialogs: PeriodDialogState;
  readonly mutations: PeriodMutations;
  readonly rowActions: PeriodActionHandlers;
  readonly rows: PeriodRowQueries;
}

function usePeriodsTab(timeZone: string) {
  const [showArchive, setShowArchive] = useState(false);
  const url = useUrlFilters([{ name: "search", param: "periodsSearch", fallback: "" }]);
  const search = url.values.search;
  const dialogs = usePeriodDialogState();
  const rows = usePeriodRows(search);
  const mutations = usePeriodMutations({
    onCreateSuccess: dialogs.closeCreate,
    onEditSuccess: dialogs.closeEdit,
    onPublishSuccess: dialogs.closePublish,
    onReopenSuccess: dialogs.closeReopen,
    onArchiveSuccess: dialogs.closeArchive,
    onDeleteSuccess: dialogs.closeDelete,
  });
  const rowActions = buildRowActions(mutations, dialogs);
  const onToggleArchive = () => setShowArchive((prev) => !prev);
  return {
    timeZone,
    showArchive,
    onToggleArchive,
    search,
    setSearch: (next: string) => url.setFilter("search", next),
    dialogs,
    mutations,
    rowActions,
    rows,
  };
}

interface PeriodsTabPartProps {
  readonly tab: PeriodsTabModel;
}

function PeriodsActiveBlock({ tab }: PeriodsTabPartProps) {
  const query = tab.rows.activeQuery;
  const stale =
    query.isError && query.data !== undefined
      ? { updatedAt: query.dataUpdatedAt, retrying: query.isFetching }
      : undefined;
  return (
    <PeriodsActiveSection
      isLoading={query.isLoading}
      isError={query.isError && query.data === undefined}
      stale={stale}
      rows={tab.rows.activeRows}
      timeZone={tab.timeZone}
      onRetry={() => {
        void query.refetch().catch(() => undefined);
      }}
      onPublish={tab.rowActions.onPublish}
      onReopen={tab.rowActions.onReopen}
      onArchive={tab.rowActions.onArchive}
      onUnarchive={tab.rowActions.onUnarchive}
      onDelete={tab.rowActions.onDelete}
      onEdit={tab.rowActions.onEdit}
      onAdd={tab.rows.allActiveRows.length === 0 ? tab.dialogs.openCreate : undefined}
    />
  );
}

function archivePaging(query: ArchiveQueryView) {
  return {
    hasLoadedRows: query.data !== undefined,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    isFetchNextPageError: query.isFetchNextPageError,
    // Keeps a post-mutation refetch alive so stale first pages are not kept.
    onLoadMore: () => {
      void query.fetchNextPage({ cancelRefetch: false });
    },
  };
}

function archiveCount(query: ArchiveQueryView, rows: readonly PeriodListItem[]) {
  if (query.data === undefined || query.hasNextPage) return undefined;
  return rows.length;
}

function PeriodsArchiveBlock({ tab }: PeriodsTabPartProps) {
  const query = tab.rows.archiveQuery;
  return (
    <PeriodsArchiveSection
      expanded={tab.showArchive}
      onToggle={tab.onToggleArchive}
      archiveCount={archiveCount(query, tab.rows.archiveRows)}
      isLoading={query.isLoading}
      isError={query.isError}
      paging={archivePaging(query)}
      rows={tab.rows.filteredArchiveRows}
      timeZone={tab.timeZone}
      onRetry={() => {
        void query.refetch().catch(() => undefined);
      }}
      onPublish={tab.rowActions.onPublish}
      onReopen={tab.rowActions.onReopen}
      onArchive={tab.rowActions.onArchive}
      onUnarchive={tab.rowActions.onUnarchive}
      onDelete={tab.rowActions.onDelete}
      onEdit={tab.rowActions.onEdit}
    />
  );
}

function PeriodsTabLayout({ tab }: PeriodsTabPartProps) {
  return (
    <div className="space-y-6">
      <PeriodsTabHeader
        activeCount={tab.rows.allActiveRows.length}
        search={tab.search}
        onSearchChange={tab.setSearch}
        onNewPeriod={tab.dialogs.openCreate}
      />
      <PeriodsActiveBlock tab={tab} />
      <PeriodsArchiveBlock tab={tab} />
      <PeriodsTabDialogs dialogs={tab.dialogs} mutations={tab.mutations} timeZone={tab.timeZone} />
    </div>
  );
}

export function PeriodsTab({ timeZone }: PeriodsTabProps): JSX.Element {
  const tab = usePeriodsTab(timeZone);
  return <PeriodsTabLayout tab={tab} />;
}
