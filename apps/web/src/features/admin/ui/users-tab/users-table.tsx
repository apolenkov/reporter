"use client";

import { shortName } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { JSX } from "react";
import { type ReactNode, useCallback, useMemo, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UserRowActions } from "../user-row-actions/user-row-actions";

interface UsersTableProps {
  readonly users: readonly AdminUserView[];
  readonly deactivatePending: boolean;
  readonly activatePending: boolean;
  readonly onEdit: (user: AdminUserView) => void;
  readonly onDeactivate: (user: AdminUserView, trigger?: HTMLButtonElement) => void;
  readonly onActivate: (user: AdminUserView) => void;
  readonly onDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
}

// Finding 17-M-admin1-5: a long list gave no way to group people by name,
// e-mail, role or group. Sorting lives in the table itself: the user list is
// short and the order is a local reading aid, not a shareable link.
type SortKey = "colName" | "colEmail" | "colRole" | "colGroup";

interface SortState {
  readonly key: SortKey;
  readonly dir: "asc" | "desc";
}

const COLUMN_SPECS = [
  { key: "colName", alignRight: false, sortKey: "colName" },
  { key: "colEmail", alignRight: false, sortKey: "colEmail" },
  { key: "colRole", alignRight: false, sortKey: "colRole" },
  { key: "colGroup", alignRight: false, sortKey: "colGroup" },
  { key: "colPosition", alignRight: false, sortKey: null },
  { key: "colActions", alignRight: true, sortKey: null },
] as const satisfies readonly {
  readonly key: string;
  readonly alignRight: boolean;
  readonly sortKey: SortKey | null;
}[];

type ColumnSpec = (typeof COLUMN_SPECS)[number];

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

function useSortedUsers(users: readonly AdminUserView[], sort: SortState | null) {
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

// Between `sm` and `lg` the columns tighten so that none hides under the pinned one;
// below `md` they cannot all fit, so the actions column is not pinned there.
const USER_CELL_CLASS = "min-w-0 px-3 py-1 sm:px-4 sm:py-2 sm:align-middle sm:max-lg:px-1.5";

interface SortHeadProps {
  readonly sort: SortState | null;
  readonly onSort: (key: SortKey) => void;
}

function ariaSortValue(
  sort: SortState | null,
  sortKey: SortKey | null,
): "ascending" | "descending" | "none" | undefined {
  if (sortKey === null) return undefined;
  if (sort?.key !== sortKey) return "none";
  return sort.dir === "asc" ? "ascending" : "descending";
}

function SortIcon({ dir }: { readonly dir: "asc" | "desc" | null }) {
  if (dir === null) return null;
  const Icon = dir === "asc" ? ArrowUp : ArrowDown;
  return <Icon aria-hidden="true" className="size-3.5 shrink-0" />;
}

function SortableHeading({
  column,
  label,
  sort,
  onSort,
}: SortHeadProps & { readonly column: SortKey; readonly label: string }) {
  const active = sort?.key === column ? sort.dir : null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-semibold text-[var(--color-foreground)]"
      onClick={() => {
        onSort(column);
      }}
    >
      {label}
      <SortIcon dir={active} />
    </button>
  );
}

interface ColumnHeadProps extends SortHeadProps {
  readonly column: ColumnSpec;
}

function UsersColumnHead({ column, sort, onSort }: ColumnHeadProps) {
  const t = useTranslations("adminCore");
  const { key, alignRight, sortKey } = column;
  return (
    <TableHead
      aria-sort={ariaSortValue(sort, sortKey)}
      className={
        alignRight
          ? "text-right sm:max-lg:px-1.5 sm:max-md:static sm:max-md:shadow-none"
          : "sm:max-lg:px-1.5"
      }
      stickyEnd={key === "colActions"}
    >
      {sortKey === null ? (
        t(`users.${key}`)
      ) : (
        <SortableHeading column={sortKey} label={t(`users.${key}`)} sort={sort} onSort={onSort} />
      )}
    </TableHead>
  );
}

function UsersTableHead({ sort, onSort }: SortHeadProps) {
  return (
    <TableHeader className="sticky top-0 z-10 max-sm:sr-only">
      <TableRow>
        {COLUMN_SPECS.map((column) => (
          <UsersColumnHead key={column.key} column={column} sort={sort} onSort={onSort} />
        ))}
      </TableRow>
    </TableHeader>
  );
}

export function UsersTable({ users, ...rowActions }: UsersTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  const [sort, setSort] = useState<SortState | null>(null);
  const sortedUsers = useSortedUsers(users, sort);
  const requestSort = (key: SortKey) => {
    setSort((current) => {
      if (current?.key !== key) return { key, dir: "asc" };
      return { key, dir: current.dir === "asc" ? "desc" : "asc" };
    });
  };
  return (
    <Table
      label={t("users.title")}
      stickyHeader
      className="table-fixed sm:table-auto"
      data-testid="users-table"
    >
      <UsersTableHead sort={sort} onSort={requestSort} />
      <tbody className="block sm:table-row-group">
        {sortedUsers.map((user) => (
          <UserRow key={user.id} user={user} {...rowActions} />
        ))}
      </tbody>
    </Table>
  );
}

type UserRowProps = Omit<UsersTableProps, "users"> & {
  readonly user: AdminUserView;
};

function UserMetadataCell({
  label,
  fullWidth = false,
  className = "",
  children,
}: {
  readonly label: string;
  readonly fullWidth?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <TableCell
      className={`${USER_CELL_CLASS} break-words text-[var(--color-muted-foreground)]${fullWidth ? " col-span-full" : ""} ${className}`}
    >
      <span className="mb-1 block text-xs font-semibold sm:hidden">{label}</span>
      {children}
    </TableCell>
  );
}

// A narrow table breaks an address after "@", not in the middle of a word.
function EmailText({ email }: { readonly email: string }) {
  const at = email.indexOf("@") + 1;
  const breaks = at > 0 && at < email.length;
  return (
    <>
      {email.slice(0, at)}
      {breaks ? <wbr /> : null}
      {email.slice(at)}
    </>
  );
}

function UserNameCell({ user }: { readonly user: AdminUserView }) {
  const t = useTranslations("adminCore");
  return (
    <TableCell
      className={`${USER_CELL_CLASS} col-span-full font-medium text-[var(--color-foreground)]`}
    >
      <span className="flex flex-wrap items-center gap-2 break-words">
        {shortName(user)}
        {!user.isActive && (
          <Badge tone="neutral" className="px-2">
            {t("users.inactiveBadge")}
          </Badge>
        )}
      </span>
    </TableCell>
  );
}

function PositionCell({ position }: { readonly position: string }) {
  const t = useTranslations("adminCore");
  if (position) {
    return (
      <UserMetadataCell label={t("users.colPosition")} fullWidth>
        {position}
      </UserMetadataCell>
    );
  }
  return (
    <TableCell
      className={`${USER_CELL_CLASS} hidden sm:table-cell`}
      data-testid="users-empty-position-cell"
    >
      —
    </TableCell>
  );
}

function UserRow(props: UserRowProps) {
  const { user } = props;
  const t = useTranslations("adminCore");
  return (
    <TableRow className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(7rem,40%)),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] has-[button[aria-expanded=true]]:bg-[color-mix(in_srgb,var(--color-muted)_45%,transparent)] sm:table-row sm:py-0">
      <UserNameCell user={user} />
      <UserMetadataCell label={t("users.colEmail")} fullWidth className="sm:max-lg:text-compact">
        <EmailText email={user.email} />
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colRole")}>
        <RoleBadge role={user.role} />
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colGroup")}>{user.department}</UserMetadataCell>
      <PositionCell position={user.position?.trim() ?? ""} />
      <TableCell
        stickyEnd
        className={`${USER_CELL_CLASS} col-span-full pt-3 text-right sm:align-middle sm:max-md:static sm:max-md:shadow-none`}
      >
        <UserRowActions {...props} />
      </TableCell>
    </TableRow>
  );
}

function RoleBadge({ role }: { readonly role: AdminUserView["role"] }) {
  const common = useTranslations("common");

  return <Badge tone="neutral">{common(`roles.${role}`)}</Badge>;
}
