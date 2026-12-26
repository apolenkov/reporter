"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import { type JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import { TabHeader, TabPrimaryButton, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import {
  type ArchiveQueryView,
  type PeriodRowQueries,
  usePeriodRows,
} from "../../model/periods/use-period-rows";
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
    onUnarchive: (row: PeriodListItem) => {
      mutations.unarchiveMut.mutate({ periodId: row.id });
    },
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
  readonly activeCount: number | undefined;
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
      count={
        props.activeCount === undefined
          ? undefined
          : t("tab.activeCount", { count: props.activeCount })
      }
      search={<PeriodsTabSearch search={props.search} onSearchChange={props.onSearchChange} />}
      actions={<PeriodsTabNewButton onNewPeriod={props.onNewPeriod} />}
    />
  );
}

interface PeriodsTabProps {
  readonly periodLengthDays?: number | undefined;
  readonly snapshotIssue?: ((retryLists?: () => void) => JSX.Element) | undefined;
  /** The organization's zone: deadlines are entered and shown on its clock. */
  readonly timeZone: string;
}

interface PeriodsTabModel {
  readonly periodLengthDays: number | undefined;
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

// The archive section had a local-only toggle, so an
// archive view could not be shared by an address. The expanded state now
// lives in the page URL under the same tab-scoped naming as the filters.
const PERIODS_ARCHIVE_VALUES = ["active", "archived"] as const;

function usePeriodsUrl() {
  const url = useUrlFilters([
    { name: "search", param: "periodsSearch", fallback: "" },
    {
      name: "archive",
      param: "periodsArchive",
      fallback: "active",
      allowedValues: PERIODS_ARCHIVE_VALUES,
    },
  ]);
  const showArchive = url.values.archive === "archived";
  return {
    search: url.values.search,
    showArchive,
    setSearch: (next: string) => {
      url.setFilter("search", next);
    },
    onToggleArchive: () => {
      url.setFilter("archive", showArchive ? "active" : "archived");
    },
  };
}

function usePeriodsTab(timeZone: string, periodLengthDays: number | undefined) {
  const { search, showArchive, setSearch, onToggleArchive } = usePeriodsUrl();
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
  return {
    timeZone,
    periodLengthDays,
    showArchive,
    onToggleArchive,
    search,
    setSearch,
    dialogs,
    mutations,
    rowActions,
    rows,
  };
}

interface PeriodsTabPartProps {
  readonly tab: PeriodsTabModel;
}

function bothRefreshesFailed(tab: PeriodsTabModel) {
  const { activeQuery: active, archiveQuery: archive } = tab.rows;
  return (
    tab.showArchive &&
    active.isError &&
    active.data !== undefined &&
    archive.isError &&
    archive.data !== undefined &&
    !archive.isFetchNextPageError
  );
}

function stalePeriods(tab: PeriodsTabModel) {
  const { activeQuery: active, archiveQuery: archive } = tab.rows;
  if (!active.isError || active.data === undefined) return undefined;
  if (!bothRefreshesFailed(tab))
    return { updatedAt: active.dataUpdatedAt, retrying: active.isFetching };
  return {
    updatedAt: Math.min(active.dataUpdatedAt, archive.dataUpdatedAt),
    retrying: active.isFetching || archive.isFetching,
  };
}
function PeriodsActiveBlock({ tab }: PeriodsTabPartProps) {
  const query = tab.rows.activeQuery;
  return (
    <PeriodsActiveSection
      isLoading={query.isLoading}
      isError={query.isError && query.data === undefined}
      stale={stalePeriods(tab)}
      rows={tab.rows.activeRows}
      timeZone={tab.timeZone}
      onRetry={() => {
        void query.refetch({ cancelRefetch: false }).catch(() => undefined);
        if (bothRefreshesFailed(tab))
          void tab.rows.archiveQuery.refetch({ cancelRefetch: false }).catch(() => undefined);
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
      isError={query.isError && !bothRefreshesFailed(tab)}
      retrying={query.isFetching}
      paging={archivePaging(query)}
      rows={tab.rows.filteredArchiveRows}
      timeZone={tab.timeZone}
      onRetry={() => {
        void query.refetch({ cancelRefetch: false }).catch(() => undefined);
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
        activeCount={
          tab.rows.activeQuery.data === undefined ? undefined : tab.rows.activeRows.length
        }
        search={tab.search}
        onSearchChange={tab.setSearch}
        onNewPeriod={tab.dialogs.openCreate}
      />
      <PeriodsActiveBlock tab={tab} />
      <PeriodsArchiveBlock tab={tab} />
      <PeriodsTabDialogs
        existing={tab.rows.allActiveRows}
        periodLengthDays={tab.periodLengthDays}
        dialogs={tab.dialogs}
        mutations={tab.mutations}
        timeZone={tab.timeZone}
      />
    </div>
  );
}

function initialFailure(query: Pick<ArchiveQueryView, "isError" | "data">) {
  return query.isError && query.data === undefined;
}

export function PeriodsTab({
  timeZone,
  periodLengthDays,
  snapshotIssue,
}: PeriodsTabProps): JSX.Element {
  const tab = usePeriodsTab(timeZone, periodLengthDays);
  const { activeQuery, archiveQuery } = tab.rows;
  if (snapshotIssue && initialFailure(activeQuery) && initialFailure(archiveQuery)) {
    return snapshotIssue(() => {
      void activeQuery.refetch({ cancelRefetch: false }).catch(() => undefined);
      void archiveQuery.refetch({ cancelRefetch: false }).catch(() => undefined);
    });
  }
  return (
    <>
      {snapshotIssue?.()}
      <PeriodsTabLayout tab={tab} />
    </>
  );
}
