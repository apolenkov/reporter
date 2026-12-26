"use client";

import { sessionRoleSchema } from "@weeklyreport/shared";
import { useMemo } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import {
  type UrlFilterField,
  type UrlFilters,
  useUrlFilters,
} from "../../../../shared/lib/navigation/use-url-filters";
import type { AdminGroupView, AdminUserView } from "../admin-types/admin-types";
import {
  filterAdminUsers,
  type UserGroupFilter,
  type UserRoleFilter,
  type UserStatusFilter,
} from "./user-table-filters";

export interface UsersFilterState {
  readonly resetFilters: () => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly roleFilter: UserRoleFilter;
  readonly setRoleFilter: (next: UserRoleFilter) => void;
  readonly groupFilter: UserGroupFilter;
  readonly setGroupFilter: (next: UserGroupFilter) => void;
  readonly statusFilter: UserStatusFilter;
  readonly setStatusFilter: (next: UserStatusFilter) => void;
  readonly filteredUsers: readonly AdminUserView[];
}

const USER_STATUS_VALUES: readonly UserStatusFilter[] = ["active", "inactive", "all"];
const USER_ROLE_VALUES: readonly UserRoleFilter[] = ["all", ...sessionRoleSchema.options];

type UserFilterName = "search" | "status" | "role" | "group";

function roleFilterFrom(value: string): UserRoleFilter {
  return USER_ROLE_VALUES.find((candidate) => candidate === value) ?? "all";
}

function statusFilterFrom(value: string): UserStatusFilter {
  return USER_STATUS_VALUES.find((candidate) => candidate === value) ?? "active";
}

function userFilterDescriptors(
  groups: AdminGroupView[],
): readonly UrlFilterField<UserFilterName>[] {
  return [
    { name: "search", param: "usersSearch", fallback: "" },
    { name: "status", param: "usersStatus", fallback: "active", allowedValues: USER_STATUS_VALUES },
    { name: "role", param: "usersRole", fallback: "all", allowedValues: USER_ROLE_VALUES },
    {
      name: "group",
      param: "usersGroup",
      fallback: "all",
      allowedValues: ["all", ...groups.map((group) => group.id)],
    },
  ];
}

/** Write individual choices and the full reset to the same URL state. */
function usersFilterSetters(
  url: UrlFilters<UserFilterName>,
): Pick<
  UsersFilterState,
  "resetFilters" | "setSearch" | "setRoleFilter" | "setGroupFilter" | "setStatusFilter"
> {
  return {
    resetFilters: () => {
      url.resetFilters({ status: "all" });
    },
    setSearch: (next) => {
      url.setFilter("search", next);
    },
    setRoleFilter: (next) => {
      url.setFilter("role", next);
    },
    setGroupFilter: (next) => {
      url.setFilter("group", next ?? "all");
    },
    setStatusFilter: (next) => {
      url.setFilter("status", next);
    },
  };
}

export function useUsersFilterState(
  users: AdminUserView[],
  groups: AdminGroupView[],
): UsersFilterState {
  const locale = useAppLocale();
  const url = useUrlFilters(userFilterDescriptors(groups));
  const search = url.values.search;
  const roleFilter = roleFilterFrom(url.values.role);
  const statusFilter = statusFilterFrom(url.values.status);
  const groupFilter: UserGroupFilter = url.values.group === "all" ? null : url.values.group;
  const filteredUsers = useMemo(
    () =>
      filterAdminUsers(
        users,
        { search, role: roleFilter, groupId: groupFilter, status: statusFilter },
        locale,
      ),
    [search, roleFilter, groupFilter, statusFilter, users, locale],
  );
  return {
    search,
    roleFilter,
    groupFilter,
    statusFilter,
    filteredUsers,
    ...usersFilterSetters(url),
  };
}
