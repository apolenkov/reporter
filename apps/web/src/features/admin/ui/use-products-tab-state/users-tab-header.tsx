"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import {
  TabFilter,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../../shared/ui/tabs/tab-header";
import type { UsersFilterState } from "../../model/timezone-options/use-users-filter-state";
import {
  type UserRoleFilter,
  userRoleFilterOptions,
  type UserStatusFilter,
  userStatusFilterOptions,
} from "../../model/timezone-options/user-table-filters";

interface FilterOption {
  readonly value: string;
  readonly label: string;
}

function UsersFilters({
  filters,
  groupFilterOptions,
}: {
  readonly filters: UsersFilterState;
  readonly groupFilterOptions: readonly FilterOption[];
}) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const statusOptions = userStatusFilterOptions(locale);
  const roleOptions = userRoleFilterOptions(locale);
  return (
    <>
      <TabFilter
        value={filters.statusFilter}
        onChange={(v) => {
          filters.setStatusFilter(v as UserStatusFilter);
        }}
        options={statusOptions}
        testId="users-status-filter"
        ariaLabel={t("users.filterStatusAria")}
      />
      <TabFilter
        value={filters.roleFilter}
        onChange={(v) => {
          filters.setRoleFilter(v as UserRoleFilter);
        }}
        options={roleOptions}
        testId="users-role-filter"
        ariaLabel={t("users.filterRoleAria")}
      />
      <TabFilter
        value={filters.groupFilter ?? "all"}
        onChange={(v) => {
          filters.setGroupFilter(v === "all" ? null : v);
        }}
        options={groupFilterOptions}
        testId="users-group-filter"
        ariaLabel={t("users.filterGroupAria")}
      />
    </>
  );
}

function activeUserFilterCount(filters: UsersFilterState): number {
  return (
    Number(filters.statusFilter !== "active") +
    Number(filters.roleFilter !== "all") +
    Number(filters.groupFilter !== null)
  );
}

export function UsersTabHeader({
  userCount,
  filters,
  groupFilterOptions,
  onAdd,
}: {
  readonly userCount: number;
  readonly filters: UsersFilterState;
  readonly groupFilterOptions: readonly FilterOption[];
  readonly onAdd: () => void;
}): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      title={t("users.title")}
      description={t("users.description")}
      count={t("users.count", { count: userCount })}
      filters={<UsersFilters filters={filters} groupFilterOptions={groupFilterOptions} />}
      filtersActiveCount={activeUserFilterCount(filters)}
      search={
        <TabSearch
          value={filters.search}
          onChange={filters.setSearch}
          placeholder={t("users.searchPlaceholder")}
          testId="users-search"
          ariaLabel={t("users.searchAria")}
        />
      }
      actions={
        <TabPrimaryButton
          label={t("users.add")}
          ariaLabel={t("users.addAria")}
          icon={<PlusIcon />}
          onClick={onAdd}
        />
      }
    />
  );
}
