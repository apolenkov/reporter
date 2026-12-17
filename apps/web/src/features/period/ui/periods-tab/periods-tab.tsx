"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { PeriodListItem } from "@weeklyreport/shared";
import { type JSX, useMemo, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodLabel, formatPeriodRange } from "../../../../shared/lib/format/format-date";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import {
  type PeriodMutations,
  usePeriodMutations,
} from "../../model/use-lead-form-fill-from/use-period-mutations";
import { type PeriodDialogState, usePeriodDialogState } from "../dialogs/use-period-dialog-state";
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

function usePeriodRows(showArchive: boolean, search: string) {
  const trpc = useTRPC();
  const locale = useAppLocale();

  const activeQuery = useQuery(trpc.admin.listPeriodsByState.queryOptions({ bucket: "active" }));
  // Archive section is collapsed by default. The query stays disabled until
  // the user opens the section (single round-trip for the active bucket).
  // Keyset-paged: the archive grows without bound (C0455).
  const archiveQuery = useInfiniteQuery({
    ...trpc.admin.listPeriodsByState.infiniteQueryOptions(
      { bucket: "archive" },
      { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
    ),
    enabled: showArchive,
  });

  const allActiveRows = useMemo(() => activeQuery.data?.periods ?? [], [activeQuery.data]);
  const archiveRows = useMemo(
    () => archiveQuery.data?.pages.flatMap((page) => page.periods) ?? [],
    [archiveQuery.data],
  );
  const activeRows = useMemo(
    () => filterPeriodRows(allActiveRows, search, locale),
    [allActiveRows, search, locale],
  );
  const filteredArchiveRows = useMemo(
    () => filterPeriodRows(archiveRows, search, locale),
    [archiveRows, search, locale],
  );

  return {
    activeQuery,
    archiveQuery,
    allActiveRows,
    activeRows,
    filteredArchiveRows,
  };
}

function buildRowActions(mutations: PeriodMutations, dialogs: PeriodDialogState) {
  return {
    onPublish: dialogs.requestPublish,
    onReopen: dialogs.requestReopen,
    onArchive: (row: PeriodListItem) => mutations.archiveMut.mutate({ periodId: row.id }),
    onUnarchive: (row: PeriodListItem) => mutations.unarchiveMut.mutate({ periodId: row.id }),
    onDelete: dialogs.requestDelete,
    onEdit: dialogs.openEdit,
  };
}

function PeriodsTabHeader({
  activeCount,
  search,
  onSearchChange,
  onNewPeriod,
}: {
  readonly activeCount: number;
  readonly search: string;
  readonly onSearchChange: (next: string) => void;
  readonly onNewPeriod: () => void;
}) {
  const t = useTranslations("adminPeriod");
  return (
    <TabHeader
      title={t("tab.title")}
      description={t("tab.description")}
      count={t("tab.activeCount", { count: activeCount })}
      search={
        <TabSearch
          value={search}
          onChange={onSearchChange}
          placeholder={t("tab.searchPlaceholder")}
          testId="periods-search"
          ariaLabel={t("tab.searchAria")}
        />
      }
      actions={
        <button
          type="button"
          onClick={onNewPeriod}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)]"
          aria-label={t("tab.newPeriod")}
          data-testid="periods-new-button"
        >
          <PlusIcon />
          {t("tab.newPeriod")}
        </button>
      }
    />
  );
}

function PeriodsTabDialogsSlot({
  dialogs,
  mutations,
}: {
  readonly dialogs: PeriodDialogState;
  readonly mutations: PeriodMutations;
}) {
  const { createMut, updateMut, deleteMut } = mutations;
  const { editingRow, publishConfirm, reopenConfirm, deleteConfirm } = dialogs;

  return (
    <PeriodsTabDialogs
      showCreate={dialogs.showCreate}
      onCancelCreate={dialogs.closeCreate}
      // Create mode never emits `null` for weekLabel, but TS cannot see that
      // through the dialog's mode discriminator — narrow it back here.
      onSubmitCreate={(values) =>
        createMut.mutate({
          periodStart: values.periodStart,
          periodEnd: values.periodEnd,
          deadline: values.deadline,
          weekLabel: values.weekLabel ?? undefined,
        })
      }
      createIsPending={createMut.isPending}
      editingRow={editingRow}
      onCancelEdit={dialogs.closeEdit}
      onSubmitEdit={(values) =>
        editingRow && updateMut.mutate({ reportId: editingRow.id, ...values })
      }
      editIsPending={updateMut.isPending}
      publishConfirm={publishConfirm}
      publishIsPending={mutations.publishMut.isPending}
      onClosePublish={dialogs.closePublish}
      onConfirmPublish={() =>
        publishConfirm && mutations.publishMut.mutate({ reportId: publishConfirm.id })
      }
      reopenConfirm={reopenConfirm}
      reopenIsPending={mutations.reopenMut.isPending}
      onCloseReopen={dialogs.closeReopen}
      onConfirmReopen={() =>
        reopenConfirm && mutations.reopenMut.mutate({ reportId: reopenConfirm.id })
      }
      deleteConfirm={deleteConfirm}
      deleteIsPending={deleteMut.isPending}
      onCloseDelete={dialogs.closeDelete}
      onConfirmDelete={() => deleteConfirm && deleteMut.mutate({ reportId: deleteConfirm.id })}
    />
  );
}

export function PeriodsTab(): JSX.Element {
  const [showArchive, setShowArchive] = useState(false);
  const [search, setSearch] = useState("");
  const dialogs = usePeriodDialogState();

  const { activeQuery, archiveQuery, allActiveRows, activeRows, filteredArchiveRows } =
    usePeriodRows(showArchive, search);

  const mutations = usePeriodMutations({
    onCreateSuccess: dialogs.closeCreate,
    onEditSuccess: dialogs.closeEdit,
    onPublishSuccess: dialogs.closePublish,
    onReopenSuccess: dialogs.closeReopen,
    onDeleteSuccess: dialogs.closeDelete,
  });

  const rowActions = buildRowActions(mutations, dialogs);

  return (
    <div className="space-y-6">
      <PeriodsTabHeader
        activeCount={allActiveRows.length}
        search={search}
        onSearchChange={setSearch}
        onNewPeriod={dialogs.openCreate}
      />

      <PeriodsActiveSection
        isLoading={activeQuery.isLoading}
        isError={activeQuery.isError}
        rows={activeRows}
        {...rowActions}
      />

      <PeriodsArchiveSection
        expanded={showArchive}
        onToggle={() => setShowArchive((prev) => !prev)}
        isLoading={archiveQuery.isLoading}
        isError={archiveQuery.isError}
        paging={{
          hasLoadedRows: archiveQuery.data !== undefined,
          hasNextPage: archiveQuery.hasNextPage,
          isFetchingNextPage: archiveQuery.isFetchingNextPage,
          isFetchNextPageError: archiveQuery.isFetchNextPageError,
          // Keeps a post-mutation refetch alive so stale first pages are not kept.
          onLoadMore: () => {
            void archiveQuery.fetchNextPage({ cancelRefetch: false });
          },
        }}
        rows={filteredArchiveRows}
        {...rowActions}
      />

      <PeriodsTabDialogsSlot dialogs={dialogs} mutations={mutations} />
    </div>
  );
}
