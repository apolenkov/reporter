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
import type { JSX } from "react";
import { type ReactNode, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UserRowActions } from "../user-row-actions/user-row-actions";
import {
  ariaSortValue,
  SortableHeading,
  type SortHeadProps,
  type SortKey,
  type SortState,
  UsersSortSelect,
  useSortedUsers,
} from "./users-table-sorting";

interface UsersTableProps {
  readonly users: readonly AdminUserView[];
  readonly deactivatePending: boolean;
  readonly activatePending: boolean;
  readonly onEdit: (user: AdminUserView) => void;
  readonly onDeactivate: (user: AdminUserView, trigger?: HTMLButtonElement) => void;
  readonly onActivate: (user: AdminUserView) => void;
  readonly onDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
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

// Between `sm` and `lg` the columns tighten so that none hides under the pinned one;
// below `md` they cannot all fit, so the actions column is not pinned there.
const USER_CELL_CLASS = "min-w-0 px-3 py-1 sm:px-4 sm:py-2 sm:align-middle sm:max-lg:px-1.5";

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
    <TableHeader className="sticky top-0 z-10 max-sm:hidden">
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
    <>
      <UsersSortSelect sort={sort} onChange={setSort} />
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
    </>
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
      <UserMetadataCell label={t("users.colPosition")} fullWidth className="sm:max-lg:text-compact">
        <span className="block [overflow-wrap:anywhere] lg:max-w-40 lg:truncate" title={position}>
          {position}
        </span>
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

// Between `sm` and `lg` smaller letters and a least width keep an ordinary long word whole.
function GroupCell({ department }: { readonly department: string }) {
  const t = useTranslations("adminCore");
  return (
    <UserMetadataCell label={t("users.colGroup")} fullWidth className="sm:max-lg:text-compact">
      <span
        className="block [overflow-wrap:anywhere] sm:max-lg:min-w-25 lg:max-w-40 lg:truncate"
        title={department}
      >
        {department}
      </span>
    </UserMetadataCell>
  );
}

function UserRow(props: UserRowProps) {
  const { user } = props;
  const t = useTranslations("adminCore");
  return (
    <TableRow className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(7rem,40%)),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] has-[button[aria-expanded=true]]:bg-[color-mix(in_srgb,var(--color-muted)_45%,transparent)] sm:table-row sm:py-0">
      <UserNameCell user={user} />
      <UserMetadataCell
        label={t("users.colEmail")}
        fullWidth
        className="sm:max-lg:text-compact xl:whitespace-nowrap"
      >
        <EmailText email={user.email} />
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colRole")}>
        <RoleBadge role={user.role} />
      </UserMetadataCell>
      <GroupCell department={user.department} />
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
