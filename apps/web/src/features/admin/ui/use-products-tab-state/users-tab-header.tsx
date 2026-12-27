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

interface UsersFiltersProps {
  readonly filters: UsersFilterState;
  readonly groupFilterOptions: readonly FilterOption[];
}

function StatusAndRoleFilters({ filters }: Pick<UsersFiltersProps, "filters">) {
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
    </>
  );
}

function UsersFilters({ filters, groupFilterOptions }: UsersFiltersProps) {
  const t = useTranslations("adminCore");
  return (
    <>
      <StatusAndRoleFilters filters={filters} />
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

// The counter on «Filters» counts restrictions the list actually applies.
// The scope default («Active», «Pending») hides archived or decided rows too,
// so it counts: an applied filter must never read as «no filters».
function activeUserFilterCount(filters: UsersFilterState): number {
  return (
    Number(filters.statusFilter !== "all") +
    Number(filters.roleFilter !== "all") +
    Number(filters.groupFilter !== null)
  );
}

function UsersSearch({ filters }: Pick<UsersFiltersProps, "filters">) {
  const t = useTranslations("adminCore");
  return (
    <TabSearch
      value={filters.search}
      onChange={filters.setSearch}
      placeholder={t("users.searchPlaceholder")}
      testId="users-search"
      ariaLabel={t("users.searchAria")}
    />
  );
}

interface UsersTabHeaderProps extends UsersFiltersProps {
  readonly userCount: number;
  readonly onAdd: () => void;
}

function UserCount({ count }: { readonly count: number }) {
  const t = useTranslations("adminCore");
  return (
    <>
      <span className="max-sm:sr-only">{t("users.count", { count })}</span>
      <span aria-hidden="true" className="sm:hidden">
        {count}
      </span>
    </>
  );
}

export function UsersTabHeader({
  userCount,
  filters,
  groupFilterOptions,
  onAdd,
}: UsersTabHeaderProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      title={t("users.title")}
      description={t("users.description")}
      count={<UserCount count={userCount} />}
      filters={<UsersFilters filters={filters} groupFilterOptions={groupFilterOptions} />}
      filtersActiveCount={activeUserFilterCount(filters)}
      search={<UsersSearch filters={filters} />}
      actions={
        <TabPrimaryButton
          phoneLabel={t("shell.addShort")}
          label={t("users.add")}
          ariaLabel={t("users.addAria")}
          icon={<PlusIcon />}
          onClick={onAdd}
        />
      }
    />
  );
}
