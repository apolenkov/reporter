"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import { type Dispatch, type JSX, type SetStateAction, useState } from "react";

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

// Commands pre-bound to this hook's state setters.
function booleanToggle(setter: Dispatch<SetStateAction<boolean>>): () => void {
  return () => {
    setter((current) => !current);
  };
}

function searchSetter<K extends string>(
  setFilter: (name: K, value: string) => void,
  name: K,
): (next: string) => void {
  return (next) => {
    setFilter(name, next);
  };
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
  const onToggleArchive = booleanToggle(setShowArchive);
  return {
    timeZone,
    showArchive,
    onToggleArchive,
    search,
    setSearch: searchSetter(url.setFilter, "search"),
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
