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

function usePeriodRows(search: string) {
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
  });

  const allActiveRows = useMemo(() => activeQuery.data?.periods ?? [], [activeQuery.data]);
  const archiveRows = useMemo(
    () => archiveQuery.data?.pages.flatMap((page) => page.periods) ?? [],
    [archiveQuery.data],
  );
  const activeRows = useMemo(() => {
    const rows = filterPeriodRows(allActiveRows, search, locale);
    return [...rows].sort(
      (left, right) => Number(right.periodState === "open") - Number(left.periodState === "open"),
    );
  }, [allActiveRows, search, locale]);
  const filteredArchiveRows = useMemo(
    () => filterPeriodRows(archiveRows, search, locale),
    [archiveRows, search, locale],
  );

  return {
    activeQuery,
    archiveQuery,
    allActiveRows,
    activeRows,
    archiveRows,
    filteredArchiveRows,
  };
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
        <TabPrimaryButton
          label={t("tab.newPeriod")}
          ariaLabel={t("tab.newPeriod")}
          icon={<PlusIcon />}
          onClick={onNewPeriod}
          testId="periods-new-button"
          className="max-lg:min-h-(--touch-target-min)"
        />
      }
    />
  );
}

interface PeriodsTabProps {
  /** The organization's zone: deadlines are entered and shown on its clock. */
  readonly timeZone: string;
}

export function PeriodsTab({ timeZone }: PeriodsTabProps): JSX.Element {
  const [showArchive, setShowArchive] = useState(false);
  const url = useUrlFilters([{ name: "search", param: "periodsSearch", fallback: "" }]);
  const search = url.values.search;
  const dialogs = usePeriodDialogState();

  const { activeQuery, archiveQuery, allActiveRows, activeRows, archiveRows, filteredArchiveRows } =
    usePeriodRows(search);

  const mutations = usePeriodMutations({
    onCreateSuccess: dialogs.closeCreate,
    onEditSuccess: dialogs.closeEdit,
    onPublishSuccess: dialogs.closePublish,
    onReopenSuccess: dialogs.closeReopen,
    onArchiveSuccess: dialogs.closeArchive,
    onDeleteSuccess: dialogs.closeDelete,
  });

  const rowActions = buildRowActions(mutations, dialogs);

  return (
    <div className="space-y-6">
      <PeriodsTabHeader
        activeCount={allActiveRows.length}
        search={search}
        onSearchChange={(next) => url.setFilter("search", next)}
        onNewPeriod={dialogs.openCreate}
      />

      <PeriodsActiveSection
        isLoading={activeQuery.isLoading}
        isError={activeQuery.isError && activeQuery.data === undefined}
        stale={
          activeQuery.isError && activeQuery.data !== undefined
            ? { updatedAt: activeQuery.dataUpdatedAt, retrying: activeQuery.isFetching }
            : undefined
        }
        rows={activeRows}
        timeZone={timeZone}
        onRetry={() => {
          void activeQuery.refetch().catch(() => undefined);
        }}
        {...rowActions}
        onAdd={allActiveRows.length === 0 ? dialogs.openCreate : undefined}
      />

      <PeriodsArchiveSection
        expanded={showArchive}
        onToggle={() => setShowArchive((prev) => !prev)}
        archiveCount={
          archiveQuery.data === undefined || archiveQuery.hasNextPage
            ? undefined
            : archiveRows.length
        }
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
        timeZone={timeZone}
        onRetry={() => {
          void archiveQuery.refetch().catch(() => undefined);
        }}
        {...rowActions}
      />

      <PeriodsTabDialogs dialogs={dialogs} mutations={mutations} timeZone={timeZone} />
    </div>
  );
}
