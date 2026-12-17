"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import { TabFilter, TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import {
  type UserRoleFilter,
  userRoleFilterOptions,
  type UserStatusFilter,
  userStatusFilterOptions,
} from "../../model/timezone-options/user-table-filters";
import type { UsersFilterState } from "./use-users-tab-state";

interface FilterOption {
  readonly value: string;
  readonly label: string;
}

function UsersFilterBar({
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
        onChange={(v) => filters.setStatusFilter(v as UserStatusFilter)}
        options={statusOptions}
        testId="users-status-filter"
        ariaLabel={t("users.filterStatusAria")}
      />
      <TabFilter
        value={filters.roleFilter}
        onChange={(v) => filters.setRoleFilter(v as UserRoleFilter)}
        options={roleOptions}
        testId="users-role-filter"
        ariaLabel={t("users.filterRoleAria")}
      />
      <TabFilter
        value={filters.groupFilter ?? "all"}
        onChange={(v) => filters.setGroupFilter(v === "all" ? null : v)}
        options={groupFilterOptions}
        testId="users-group-filter"
        ariaLabel={t("users.filterGroupAria")}
      />
      <TabSearch
        value={filters.search}
        onChange={filters.setSearch}
        placeholder={t("users.searchPlaceholder")}
        testId="users-search"
        ariaLabel={t("users.searchAria")}
      />
    </>
  );
}

function AddUserButton({ onClick }: { readonly onClick: () => void }) {
  const t = useTranslations("adminCore");
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)]"
      aria-label={t("users.addAria")}
    >
      <PlusIcon />
      {t("users.add")}
    </button>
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
      search={<UsersFilterBar filters={filters} groupFilterOptions={groupFilterOptions} />}
      actions={<AddUserButton onClick={onAdd} />}
    />
  );
}
