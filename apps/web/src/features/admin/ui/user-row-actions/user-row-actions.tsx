"use client";

import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { type RowActionItem, RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { useCurrentUserId } from "../../model/timezone-options/use-current-user-id";

interface UserRowActionsProps {
  readonly user: AdminUserView;
  readonly deactivatePending: boolean;
  readonly activatePending: boolean;
  readonly onEdit: (user: AdminUserView) => void;
  readonly onDeactivate: (user: AdminUserView, trigger?: HTMLButtonElement) => void;
  readonly onActivate: (user: AdminUserView) => void;
  readonly onDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
}

function activationItem(
  props: Pick<
    UserRowActionsProps,
    "user" | "deactivatePending" | "activatePending" | "onDeactivate" | "onActivate"
  > & { readonly isSelf: boolean },
  t: AppTranslator<"adminCore">,
): RowActionItem {
  const selfHint = t("users.selfActionHint");
  const active = props.user.isActive;
  const label = active ? t("users.deactivate") : t("users.activate");
  const pending = active ? props.deactivatePending : props.activatePending;
  const blockedAsSelf = props.isSelf && active;
  return {
    key: "activation",
    label,
    ariaLabel: blockedAsSelf
      ? t("users.activationBlockedAria", {
          action: label,
          name: props.user.name,
          hint: selfHint,
        })
      : t("users.activationAria", { action: label, name: props.user.name }),
    disabled: pending || blockedAsSelf,
    disabledReason: blockedAsSelf ? selfHint : undefined,
    onSelect: (trigger) => {
      if (active) props.onDeactivate(props.user, trigger);
      else props.onActivate(props.user);
    },
  };
}

function deleteItem(
  { user, onDelete, isSelf }: Pick<UserRowActionsProps, "user" | "onDelete"> & { isSelf: boolean },
  t: AppTranslator<"adminCore">,
  label: string,
): RowActionItem {
  return {
    key: "delete",
    label,
    destructive: true,
    disabled: isSelf,
    disabledReason: isSelf ? t("users.selfActionHint") : undefined,
    onSelect: (trigger) => {
      onDelete(user, trigger);
    },
  };
}

export function UserRowActions(props: UserRowActionsProps): JSX.Element {
  const { user, onEdit } = props;
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const isSelf = useCurrentUserId() === user.id;
  const items: readonly RowActionItem[] = [
    activationItem({ ...props, isSelf }, t),
    deleteItem({ ...props, isSelf }, t, common("actions.delete")),
  ];

  return (
    <RowActions
      name={user.name}
      edit={{
        ariaLabel: t("users.editAria", { name: user.name }),
        onClick: () => {
          onEdit(user);
        },
      }}
      items={items}
      wrapBelowLg
    />
  );
}
