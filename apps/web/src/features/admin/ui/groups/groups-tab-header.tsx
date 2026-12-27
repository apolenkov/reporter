"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import {
  TabFilter,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../../shared/ui/tabs/tab-header";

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

function ArchiveFilter({
  value,
  onChange,
}: {
  readonly value: ArchiveFilterValue;
  readonly onChange: (value: ArchiveFilterValue) => void;
}) {
  const t = useTranslations("adminCore");
  const archiveOptions = [
    { value: "active", label: t("groups.filterActive") },
    { value: "archived", label: t("groups.filterArchived") },
    { value: "all", label: t("groups.filterAll") },
  ] as const;
  return (
    <TabFilter
      value={value}
      onChange={(next) => {
        onChange(archiveOptions.find((option) => option.value === next)?.value ?? "active");
      }}
      options={archiveOptions}
      testId="groups-archive-filter"
      ariaLabel={t("groups.filterAria")}
    />
  );
}

// Admin UI uses "Group/Groups" wording; the Prisma model and test ids keep
// their canonical ReportingGroup terminology.
export function GroupsTabHeader(props: GroupsTabHeaderProps): JSX.Element {
  const t = useTranslations("adminCore");
  const { archiveFilter } = props;
  return (
    <TabHeader
      title={t("groups.title")}
      description={t("groups.description", { activeCount: props.activeCount })}
      count={
        <>
          <span>{t("groups.count", { totalCount: props.totalCount })}</span>
          <span aria-hidden="true" className="sm:hidden">
            · {t("groups.countActive", { activeCount: props.activeCount })}
          </span>
        </>
      }
      filters={<ArchiveFilter value={archiveFilter} onChange={props.onArchiveFilterChange} />}
      filtersActiveCount={archiveFilter === "all" ? 0 : 1} // The default «Active» scope hides archived groups: it counts.
      search={
        <TabSearch
          value={props.search}
          onChange={props.onSearchChange}
          placeholder={t("groups.searchPlaceholder")}
          testId="groups-search"
          ariaLabel={t("groups.searchAria")}
        />
      }
      actions={<AddGroupButton onAdd={props.onAdd} />}
    />
  );
}

function AddGroupButton({ onAdd }: Pick<GroupsTabHeaderProps, "onAdd">) {
  const t = useTranslations("adminCore");
  return (
    <TabPrimaryButton
      phoneLabel={t("shell.addShort")}
      label={t("groups.add")}
      ariaLabel={t("groups.addAria")}
      icon={<PlusIcon />}
      onClick={onAdd}
    />
  );
}
