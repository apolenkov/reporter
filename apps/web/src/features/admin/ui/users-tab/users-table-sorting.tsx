"use client";

import { shortName } from "@weeklyreport/shared";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { type JSX, useCallback, useMemo } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { TabFilter } from "../../../../shared/ui/tabs/tab-header";
import type { AdminUserView } from "../../model/admin-types/admin-types";

// Sorting lives in the table itself: the user list is short and the order is a
// local reading aid, not a shareable link. The column headings sort from `sm`
// up; below it the headings are not shown and a dropdown does the same.
export type SortKey = "colName" | "colEmail" | "colRole" | "colGroup";

export interface SortState {
  readonly key: SortKey;
  readonly dir: "asc" | "desc";
}

function sortText(
  user: AdminUserView,
  key: SortKey,
  roleLabel: (role: AdminUserView["role"]) => string,
): string {
  switch (key) {
    case "colName":
      return shortName(user);
    case "colEmail":
      return user.email;
    case "colRole":
      return roleLabel(user.role);
    case "colGroup":
      return user.department;
  }
}

export function useSortedUsers(
  users: readonly AdminUserView[],
  sort: SortState | null,
): readonly AdminUserView[] {
  const locale = useAppLocale();
  const common = useTranslations("common");
  const roleLabel = useCallback((role: AdminUserView["role"]) => common(`roles.${role}`), [common]);
  return useMemo(
    () =>
      sort === null
        ? users
        : users.toSorted((a, b) => {
            const order = sortText(a, sort.key, roleLabel).localeCompare(
              sortText(b, sort.key, roleLabel),
              locale,
            );
            return sort.dir === "asc" ? order : -order;
          }),
    [users, sort, locale, roleLabel],
  );
}

export interface SortHeadProps {
  readonly sort: SortState | null;
  readonly onSort: (key: SortKey) => void;
}

export function ariaSortValue(
  sort: SortState | null,
  sortKey: SortKey | null,
): "ascending" | "descending" | "none" | undefined {
  if (sortKey === null) return undefined;
  if (sort?.key !== sortKey) return "none";
  return sort.dir === "asc" ? "ascending" : "descending";
}

function SortIcon({ dir }: { readonly dir: "asc" | "desc" | null }) {
  if (dir === null) {
    return (
      <ArrowUpDown
        aria-hidden="true"
        className="size-3.5 shrink-0 text-[var(--color-muted-foreground)]"
      />
    );
  }
  const Icon = dir === "asc" ? ArrowUp : ArrowDown;
  return <Icon aria-hidden="true" className="size-3.5 shrink-0" />;
}

export function SortableHeading({
  column,
  label,
  sort,
  onSort,
}: SortHeadProps & { readonly column: SortKey; readonly label: string }): JSX.Element {
  const active = sort?.key === column ? sort.dir : null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-semibold text-[var(--color-foreground)] max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)]"
      onClick={() => {
        onSort(column);
      }}
    >
      {label}
      <SortIcon dir={active} />
    </button>
  );
}

const SORT_OPTIONS = [
  { value: "colName", labelKey: "users.sortByName" },
  { value: "colEmail", labelKey: "users.sortByEmail" },
  { value: "colRole", labelKey: "users.sortByRole" },
  { value: "colGroup", labelKey: "users.sortByGroup" },
] as const satisfies readonly { readonly value: SortKey; readonly labelKey: string }[];

export function UsersSortSelect({
  sort,
  onChange,
}: {
  readonly sort: SortState | null;
  readonly onChange: (next: SortState | null) => void;
}): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <div className="sm:hidden">
      <TabFilter
        value={sort?.key ?? "none"}
        onChange={(next) => {
          const option = SORT_OPTIONS.find(({ value }) => value === next);
          onChange(option ? { key: option.value, dir: "asc" } : null);
        }}
        options={[
          { value: "none", label: t("users.sortNone") },
          ...SORT_OPTIONS.map(({ value, labelKey }) => ({ value, label: t(labelKey) })),
        ]}
        testId="users-sort"
        ariaLabel={t("users.sortAria")}
      />
    </div>
  );
}
