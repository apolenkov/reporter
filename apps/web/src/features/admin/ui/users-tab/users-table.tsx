"use client";

import type { DbRole } from "@weeklyreport/shared";
import { shortName } from "@weeklyreport/shared";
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
  readonly onDeactivate: (user: AdminUserView) => void;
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

const ROLE_STYLES: Readonly<Record<DbRole, { readonly bg: string; readonly text: string }>> = {
  lead: {
    bg: "var(--color-chip-on-track-bg)",
    text: "var(--color-chip-on-track-text)",
  },
  head: {
    bg: "var(--color-chip-at-risk-bg)",
    text: "var(--color-chip-at-risk-text)",
  },
  admin: {
    bg: "var(--color-chip-blocked-bg)",
    text: "var(--color-chip-blocked-text)",
  },
  viewer: { bg: "var(--color-muted)", text: "var(--color-muted-foreground)" },
};

const USER_CELL_CLASS = "min-w-0 px-3 py-1 sm:px-4 sm:py-3";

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
    <div className="relative overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)]">
      <table
        className="w-full table-fixed text-left text-sm sm:table-auto"
        data-testid="users-table"
      >
        <thead className="sr-only sm:not-sr-only">
          <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
            {COLUMN_SPECS.map(({ key, alignRight }) => (
              <th
                key={key}
                className={`px-4 py-3${alignRight ? " text-right" : ""} font-semibold text-[var(--color-foreground)]`}
              >
                {t(`users.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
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
      </table>
    </div>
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
    <td
      className={`${USER_CELL_CLASS} break-words text-[var(--color-muted-foreground)]${fullWidth ? " col-span-full" : ""}`}
    >
      <span className="mb-1 block text-xs font-semibold sm:hidden">{label}</span>
      {children}
    </td>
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
  return (
    <tr className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(7rem,40%)),1fr))] gap-x-3 border-b border-[var(--color-border)] py-3 last:border-0 hover:bg-[var(--color-surface-hover)] has-[button[aria-expanded=true]]:bg-[color-mix(in_srgb,var(--color-muted)_45%,transparent)] sm:table-row sm:py-0">
      <td className={`${USER_CELL_CLASS} col-span-full font-medium text-[var(--color-foreground)]`}>
        <span className="flex flex-wrap items-center gap-2 break-words">
          {shortName(user)}
          {!user.isActive && (
            <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
              {t("users.inactiveBadge")}
            </span>
          )}
        </span>
      </td>
      <UserMetadataCell label={t("users.colEmail")} fullWidth>
        {user.email}
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colRole")}>
        <RoleBadge role={user.role} />
      </UserMetadataCell>
      <UserMetadataCell label={t("users.colGroup")}>{user.department}</UserMetadataCell>
      <UserMetadataCell label={t("users.colPosition")} fullWidth>
        {user.position ?? "—"}
      </UserMetadataCell>
      <td className={`${USER_CELL_CLASS} col-span-full pt-3 text-right sm:pt-3`}>
        <UserRowActions
          user={user}
          deactivatePending={deactivatePending}
          activatePending={activatePending}
          onEdit={onEdit}
          onDeactivate={onDeactivate}
          onActivate={onActivate}
          onDelete={onDelete}
        />
      </td>
    </tr>
  );
}

function RoleBadge({ role }: { readonly role: DbRole }) {
  const common = useTranslations("common");
  const s = ROLE_STYLES[role];

  return (
    <span
      className="inline-flex items-center rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: s.bg, color: s.text }}
    >
      {common(`roles.${role}`)}
    </span>
  );
}
