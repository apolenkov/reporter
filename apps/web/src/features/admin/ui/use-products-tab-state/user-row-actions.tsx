"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { MoreHorizontal, Trash2 } from "lucide-react";
import { type JSX, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { useCurrentUserId } from "../../model/timezone-options/use-current-user-id";

interface UserRowActionsProps {
  readonly user: AdminUserView;
  readonly deactivatePending: boolean;
  readonly activatePending: boolean;
  readonly onEdit: (user: AdminUserView) => void;
  readonly onDeactivate: (user: AdminUserView) => void;
  readonly onActivate: (user: AdminUserView) => void;
  readonly onDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
}

const ROUTINE_ACTION_CLASS =
  "btn-press inline-flex h-10 max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] min-w-10 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 text-compact font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

function UserActivationButton(
  props: Pick<
    UserRowActionsProps,
    "user" | "deactivatePending" | "activatePending" | "onDeactivate" | "onActivate"
  > & { readonly isSelf: boolean },
) {
  const t = useTranslations("adminCore");
  const selfHint = t("users.selfActionHint");
  const activation = props.user.isActive
    ? {
        label: t("users.deactivate"),
        pending: props.deactivatePending,
        action: props.onDeactivate,
        className:
          "text-[var(--color-destructive)] hover:border-[var(--color-destructive)] hover:bg-[var(--color-destructive-surface-subtle)]",
      }
    : {
        label: t("users.activate"),
        pending: props.activatePending,
        action: props.onActivate,
        className:
          "text-[var(--color-brand-accent)] hover:border-[var(--color-border-accent-hover)] hover:bg-[var(--color-success)]",
      };
  const blockedAsSelf = props.isSelf && props.user.isActive;
  return (
    <button
      type="button"
      onClick={() => activation.action(props.user)}
      disabled={activation.pending || blockedAsSelf}
      title={blockedAsSelf ? selfHint : undefined}
      className={`${ROUTINE_ACTION_CLASS} ${activation.className}`}
      aria-label={
        blockedAsSelf
          ? t("users.activationBlockedAria", {
              action: activation.label,
              name: props.user.name,
              hint: selfHint,
            })
          : t("users.activationAria", { action: activation.label, name: props.user.name })
      }
    >
      {activation.label}
    </button>
  );
}

function UserOverflowMenu({
  user,
  onDelete,
  isSelf,
}: Pick<UserRowActionsProps, "user" | "onDelete"> & {
  readonly isSelf: boolean;
}) {
  const t = useTranslations("adminCore");
  const selfHint = t("users.selfActionHint");
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          className={`${ROUTINE_ACTION_CLASS} px-0 text-[var(--color-muted-foreground)] hover:border-[var(--color-border-accent-hover)] hover:text-[var(--color-foreground)] data-[state=open]:border-[var(--color-border-accent-hover)] data-[state=open]:bg-[var(--color-muted)] data-[state=open]:text-[var(--color-foreground)]`}
          aria-label={t("users.moreActionsAria", { name: user.name })}
        >
          <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">{t("users.userActionsAria")}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-label={t("users.userActionsAria")}
        sideOffset={8}
        className="min-w-44 shadow-lg"
      >
        <DropdownMenuItem
          variant="destructive"
          disabled={isSelf}
          title={isSelf ? selfHint : undefined}
          className="min-h-10 max-md:min-h-[var(--touch-target-min)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          onSelect={() => {
            const trigger = triggerRef.current;
            if (trigger) onDelete(user, trigger);
          }}
        >
          <Trash2 aria-hidden="true" />
          {t("users.deleteUser")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function UserRowActions({
  user,
  deactivatePending,
  activatePending,
  onEdit,
  onDeactivate,
  onActivate,
  onDelete,
}: UserRowActionsProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const isSelf = useCurrentUserId() === user.id;
  return (
    <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">
      <button
        type="button"
        onClick={() => onEdit(user)}
        className={`${ROUTINE_ACTION_CLASS} text-[var(--color-brand-accent)] hover:border-[var(--color-border-accent-hover)] hover:bg-[var(--color-success)]`}
        aria-label={t("users.editAria", { name: user.name })}
      >
        {common("actions.edit")}
      </button>
      <UserActivationButton
        user={user}
        deactivatePending={deactivatePending}
        activatePending={activatePending}
        onDeactivate={onDeactivate}
        onActivate={onActivate}
        isSelf={isSelf}
      />
      <UserOverflowMenu user={user} onDelete={onDelete} isSelf={isSelf} />
    </div>
  );
}
