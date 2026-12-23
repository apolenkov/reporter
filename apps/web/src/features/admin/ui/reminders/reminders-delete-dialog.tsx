"use client";

import type { JSX, RefObject } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import type { AdminReminderPolicyView } from "../../model/admin-types/admin-types";
import {
  describeRecipient,
  formatPolicyTiming,
  formatValidityWindow,
} from "../../model/admin-types/reminders-tab-format";

interface RemindersDeleteDialogProps {
  readonly policy: AdminReminderPolicyView | null;
  readonly triggerRef?: RefObject<HTMLElement | null> | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function RemindersDeleteDialog({
  policy,
  triggerRef,
  onConfirm,
  onCancel,
}: RemindersDeleteDialogProps): JSX.Element {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <ConfirmDeleteDialog
      open={policy !== null}
      title={t("reminders.delete.title")}
      preview={
        policy
          ? `${formatPolicyTiming(policy, locale)} · ${describeRecipient(policy.audience, locale)}`
          : ""
      }
      subtitle={policy ? formatValidityWindow(policy, locale) : undefined}
      consequence={t("reminders.delete.consequence")}
      confirmLabel={common("actions.delete")}
      reversible={false}
      triggerRef={triggerRef}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
