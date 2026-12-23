"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { useCurrentUserId } from "../../model/timezone-options/use-current-user-id";
import type { UserFormData } from "../../model/timezone-options/user-form";
import { AdminEntityDialog } from "../entity-dialog/admin-entity-dialog";
import { UserEditDialogFields } from "./user-edit-dialog-fields";

interface UserEditDialogProps {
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
  readonly onCancelConflict?: (() => void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

export function UserEditDialog({
  editingUser,
  form,
  onFormChange,
  groupOptions,
  activeGroups,
  canSave,
  isSaving,
  failure,
  recordChanged,
  onShowLatest,
  onCancelConflict,
  onSave,
  onClose,
}: UserEditDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  const currentUserId = useCurrentUserId();
  const isOwnAdminRow =
    currentUserId !== null && editingUser?.id === currentUserId && editingUser.role === "admin";
  return (
    <AdminEntityDialog
      title={editingUser ? t("users.editTitle") : t("users.addTitle")}
      saveLabel={editingUser ? t("users.saveChanges") : t("users.addTitle")}
      form={form}
      canSave={canSave}
      isSaving={isSaving}
      failure={failure}
      recordChanged={recordChanged}
      onShowLatest={onShowLatest}
      onCancelConflict={onCancelConflict}
      onSave={onSave}
      onClose={onClose}
    >
      {(showErrors) => (
        <UserEditDialogFields
          form={form}
          onFormChange={onFormChange}
          groupOptions={groupOptions}
          activeGroups={activeGroups}
          roleLocked={isOwnAdminRow}
          showErrors={showErrors}
        />
      )}
    </AdminEntityDialog>
  );
}
