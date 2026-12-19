"use client";

import { type JSX, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { useCurrentUserId } from "../../model/timezone-options/use-current-user-id";
import type { UserFormData } from "../../model/timezone-options/user-form";
import { AdminEntityDialogActions } from "../activities-table/admin-entity-dialog-actions";
import { UserEditDialogFields } from "./user-edit-dialog-fields";
import { UserEditDialogShell } from "./user-edit-dialog-shell";

interface UserEditDialogProps {
  readonly editingUser: AdminUserView | null;
  readonly form: UserFormData;
  readonly onFormChange: (form: UserFormData) => void;
  readonly groupOptions: readonly AdminGroupView[];
  readonly activeGroups: readonly AdminGroupView[];
  readonly canSave: boolean;
  readonly isSaving: boolean;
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
  onSave,
  onClose,
}: UserEditDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  const currentUserId = useCurrentUserId();
  const isOwnAdminRow =
    currentUserId !== null && editingUser?.id === currentUserId && editingUser.role === "admin";
  const surfaceRef = useRef<HTMLDivElement>(null);
  const closeIfIdle = () => {
    if (!isSaving) onClose();
  };

  // Focus trap + Escape-to-close + restore-to-trigger via the shared primitive.
  // The dialog mounts on open, so the hook self-captures the opener at first
  // render and restores focus to it on close.
  useDialogFocus({
    open: true,
    onClose: closeIfIdle,
    containerRef: surfaceRef,
  });

  const dialogTitle = editingUser ? t("users.editTitle") : t("users.addTitle");
  return (
    <UserEditDialogShell
      surfaceRef={surfaceRef}
      title={dialogTitle}
      ariaLabel={dialogTitle}
      onClose={closeIfIdle}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isSaving && canSave) onSave();
        }}
      >
        <fieldset disabled={isSaving} className="contents">
          <UserEditDialogFields
            form={form}
            onFormChange={onFormChange}
            groupOptions={groupOptions}
            activeGroups={activeGroups}
            roleLocked={isOwnAdminRow}
          />
        </fieldset>
        <AdminEntityDialogActions
          canSave={canSave}
          isSaving={isSaving}
          saveLabel={editingUser ? t("users.saveChanges") : t("users.addTitle")}
          onClose={closeIfIdle}
        />
      </form>
    </UserEditDialogShell>
  );
}
