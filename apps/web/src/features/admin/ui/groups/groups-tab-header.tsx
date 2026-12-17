"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import { TabFilter, TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";

export type ArchiveFilterValue = "active" | "archived" | "all";

interface GroupsTabHeaderProps {
  readonly activeCount: number;
  readonly totalCount: number;
  readonly archiveFilter: ArchiveFilterValue;
  readonly onArchiveFilterChange: (value: ArchiveFilterValue) => void;
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly onAdd: () => void;
}

// Admin UI uses "Group/Groups" wording; the Prisma model and test ids keep
// their canonical ReportingGroup terminology.
export function GroupsTabHeader({
  activeCount,
  totalCount,
  archiveFilter,
  onArchiveFilterChange,
  search,
  onSearchChange,
  onAdd,
}: GroupsTabHeaderProps): JSX.Element {
  const t = useTranslations("adminCore");
  const archiveOptions = [
    { value: "active", label: t("groups.filterActive") },
    { value: "archived", label: t("groups.filterArchived") },
    { value: "all", label: t("groups.filterAll") },
  ] as const;

  return (
    <TabHeader
      title={t("groups.title")}
      description={t("groups.description", { activeCount })}
      count={t("groups.count", { totalCount })}
      search={
        <>
          <TabFilter
            value={archiveFilter}
            onChange={(value) => onArchiveFilterChange(value as ArchiveFilterValue)}
            options={archiveOptions}
            testId="groups-archive-filter"
            ariaLabel={t("groups.filterAria")}
          />
          <TabSearch
            value={search}
            onChange={onSearchChange}
            placeholder={t("groups.searchPlaceholder")}
            testId="groups-search"
            ariaLabel={t("groups.searchAria")}
          />
        </>
      }
      actions={
        <button
          type="button"
          onClick={onAdd}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)]"
          aria-label={t("groups.addAria")}
        >
          <PlusIcon />
          {t("groups.add")}
        </button>
      }
    />
  );
}
