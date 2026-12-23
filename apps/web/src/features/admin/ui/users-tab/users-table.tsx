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
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UserRowActions } from "../use-products-tab-state/user-row-actions";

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
  { key: "colName", alignRight: false },
  { key: "colEmail", alignRight: false },
  { key: "colRole", alignRight: false },
  { key: "colGroup", alignRight: false },
  { key: "colPosition", alignRight: false },
  { key: "colActions", alignRight: true },
] as const;

const USER_CELL_CLASS = "min-w-0 px-3 py-1 sm:px-4 sm:py-2 sm:align-middle";

export function UsersTable({
  users,
  deactivatePending,
  activatePending,
  onEdit,
  onDeactivate,
  onActivate,
  onDelete,
}: UsersTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <Table
      label={t("users.title")}
      stickyHeader
      className="table-fixed sm:table-auto"
      data-testid="users-table"
    >
      <TableHeader className="sticky top-0 z-10 max-sm:sr-only">
        <TableRow>
          {COLUMN_SPECS.map(({ key, alignRight }) => (
            <TableHead
              key={key}
              className={alignRight ? "text-right" : undefined}
              stickyEnd={key === "colActions"}
            >
              {t(`users.${key}`)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <tbody className="block sm:table-row-group">
        {users.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            deactivatePending={deactivatePending}
            activatePending={activatePending}
            onEdit={onEdit}
            onDeactivate={onDeactivate}
            onActivate={onActivate}
            onDelete={onDelete}
          />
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
  children,
}: {
  readonly label: string;
  readonly fullWidth?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <TableCell
      className={`${USER_CELL_CLASS} break-words text-[var(--color-muted-foreground)]${fullWidth ? " col-span-full" : ""}`}
    >
      <span className="mb-1 block text-xs font-semibold sm:hidden">{label}</span>
      {children}
    </TableCell>
  );
}

function UserRow({
  user,
  deactivatePending,
  activatePending,
  onEdit,
  onDeactivate,
  onActivate,
  onDelete,
}: UserRowProps) {
  const t = useTranslations("adminCore");
  const position = user.position?.trim() ?? "";
  return (
    <TableRow className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(7rem,40%)),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] has-[button[aria-expanded=true]]:bg-[color-mix(in_srgb,var(--color-muted)_45%,transparent)] sm:table-row sm:py-0">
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
      <UserMetadataCell label={t("users.colEmail")} fullWidth>
        {user.email}
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colRole")}>
        <RoleBadge role={user.role} />
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colGroup")}>{user.department}</UserMetadataCell>
      {position ? (
        <UserMetadataCell label={t("users.colPosition")} fullWidth>
          {position}
        </UserMetadataCell>
      ) : (
        <TableCell
          className={`${USER_CELL_CLASS} hidden sm:table-cell`}
          data-testid="users-empty-position-cell"
        >
          —
        </TableCell>
      )}
      <TableCell
        stickyEnd
        className={`${USER_CELL_CLASS} col-span-full pt-3 text-right sm:align-middle`}
      >
        <UserRowActions
          user={user}
          deactivatePending={deactivatePending}
          activatePending={activatePending}
          onEdit={onEdit}
          onDeactivate={onDeactivate}
          onActivate={onActivate}
          onDelete={onDelete}
        />
      </TableCell>
    </TableRow>
  );
}

function RoleBadge({ role }: { readonly role: AdminUserView["role"] }) {
  const common = useTranslations("common");

  return <Badge tone="neutral">{common(`roles.${role}`)}</Badge>;
}
