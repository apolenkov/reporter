"use client";

import type { JSX } from "react";

import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import type { AdminReminderPolicyView } from "../../model/admin-types/admin-types";
import {
  describeRecipient,
  formatPolicyTiming,
  formatValidityWindow,
} from "../../model/admin-types/reminders-tab-format";

interface RemindersDeleteDialogProps {
  readonly policy: AdminReminderPolicyView | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function RemindersDeleteDialog({
  policy,
  onConfirm,
  onCancel,
}: RemindersDeleteDialogProps): JSX.Element {
  return (
    <ConfirmDeleteDialog
      open={policy !== null}
      title="Delete reminder?"
      preview={
        policy ? `${formatPolicyTiming(policy)} · ${describeRecipient(policy.audience)}` : ""
      }
      subtitle={policy ? formatValidityWindow(policy) : undefined}
      consequence="This permanently deletes the reminder and its schedule. This cannot be undone."
      confirmLabel="Delete"
      reversible={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
