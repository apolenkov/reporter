import { sessionRoleSchema } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { AdminGroupView, AdminUserView } from "../admin-types/admin-types";

export type UserRoleFilter = (typeof sessionRoleSchema.options)[number] | "all";
// null = "all groups" (explicit absence); a group id otherwise. The DOM option
// uses the "all" literal and is converted at the boundary.
export type UserGroupFilter = string | null;

export type UserStatusFilter = "active" | "inactive" | "all";

export function userRoleFilterOptions(
  locale: AppLocale = "en",
): readonly { readonly value: UserRoleFilter; readonly label: string }[] {
  const t = createTranslatorFor(locale, "adminCore");
  const common = createTranslatorFor(locale, "common");
  return [
    { value: "all", label: t("users.allRoles") },
    ...sessionRoleSchema.options.map((role) => ({
      value: role,
      label: common(`roles.${role}`),
    })),
  ];
}

export function userStatusFilterOptions(
  locale: AppLocale = "en",
): readonly { readonly value: UserStatusFilter; readonly label: string }[] {
  const t = createTranslatorFor(locale, "adminCore");
  return [
    { value: "active", label: t("users.statusActive") },
    { value: "inactive", label: t("users.statusInactive") },
    { value: "all", label: t("users.statusAll") },
  ];
}

export function userGroupFilterOptions(
  groups: readonly AdminGroupView[],
  locale: AppLocale = "en",
): readonly { readonly value: string; readonly label: string }[] {
  const t = createTranslatorFor(locale, "adminCore");
  return [
    { value: "all", label: t("users.allGroups") },
    ...groups.map((group) => ({ value: group.id, label: group.name })),
  ];
}

interface UserTableFilters {
  readonly search: string;
  readonly role: UserRoleFilter;
  readonly groupId: UserGroupFilter;
  readonly status: UserStatusFilter;
}

function matchesSearch(user: AdminUserView, search: string, locale: AppLocale): boolean {
  const needle = search.trim().toLowerCase();
  if (needle === "") return true;
  const roleLabel = createTranslatorFor(locale, "common")(`roles.${user.role}`);
  return [user.name, user.email, user.role, roleLabel, user.department, user.position ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(needle);
}

function matchesRole(user: AdminUserView, role: UserRoleFilter): boolean {
  return role === "all" || user.role === role;
}

function matchesGroup(user: AdminUserView, groupId: UserGroupFilter): boolean {
  return groupId === null || user.groupId === groupId;
}

function matchesStatus(user: AdminUserView, status: UserStatusFilter): boolean {
  return status === "all" || user.isActive === (status === "active");
}

export function filterAdminUsers(
  users: readonly AdminUserView[],
  filters: UserTableFilters,
  locale: AppLocale = "en",
): readonly AdminUserView[] {
  return users.filter(
    (user) =>
      matchesRole(user, filters.role) &&
      matchesGroup(user, filters.groupId) &&
      matchesStatus(user, filters.status) &&
      matchesSearch(user, filters.search, locale),
  );
}
