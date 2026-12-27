"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { useCurrentUserId } from "../../model/timezone-options/use-current-user-id";
import type { UserFormData } from "../../model/timezone-options/user-form";
import { AdminEntityDialog } from "../entity-dialog/admin-entity-dialog";
import { UserEditDialogFields } from "./user-edit-dialog-fields";

interface UserEditDialogProps {
  readonly duplicateEmail?: boolean;
  readonly editingUser: AdminUserView | null;
  readonly form: UserFormData;
  readonly onFormChange: (form: UserFormData) => void;
  readonly groupOptions: readonly AdminGroupView[];
  readonly activeGroups: readonly AdminGroupView[];
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure?: string | undefined;
  readonly recordChanged?: boolean | undefined;
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

function useIsOwnAdminRow(editingUser: AdminUserView | null): boolean {
  const currentUserId = useCurrentUserId();
  return (
    currentUserId !== null && editingUser?.id === currentUserId && editingUser.role === "admin"
  );
}

export function UserEditDialog(props: UserEditDialogProps): JSX.Element {
  const {
    editingUser,
    duplicateEmail = false,
    form,
    onFormChange,
    groupOptions,
    activeGroups,
    ...dialog
  } = props;
  const t = useTranslations("adminCore");
  const fields = { duplicateEmail, form, onFormChange, groupOptions, activeGroups };
  const roleLocked = useIsOwnAdminRow(editingUser);
  return (
    <AdminEntityDialog
      title={editingUser ? t("users.editTitle") : t("users.addTitle")}
      saveLabel={editingUser ? t("users.saveChanges") : t("users.addTitle")}
      form={form}
      {...dialog}
      canSave={dialog.canSave && !duplicateEmail}
      saveBlocked={duplicateEmail}
      shortLabel={editingUser ? undefined : t("shell.addShort")}
    >
      {(showErrors) => (
        <UserEditDialogFields {...fields} roleLocked={roleLocked} showErrors={showErrors} />
      )}
    </AdminEntityDialog>
  );
}
