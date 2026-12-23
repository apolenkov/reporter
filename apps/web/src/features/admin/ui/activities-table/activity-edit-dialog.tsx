"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ActivityFormData } from "../../model/activity-form";
import type { AdminGroupView, AdminProductView } from "../../model/admin-types/admin-types";
import { AdminEntityDialog } from "../entity-dialog/admin-entity-dialog";
import { ActivityFormFields } from "./activity-form-fields";

interface ActivityEditDialogProps {
  readonly editingActivity: ProjectActivity | null;
  readonly form: ActivityFormData;
  readonly onFormChange: (form: ActivityFormData) => void;
  readonly groups: readonly AdminGroupView[];
  readonly products: readonly AdminProductView[];
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure: string | undefined;
  readonly recordChanged?: boolean | undefined;
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onCancelConflict?: (() => void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

export function ActivityEditDialog({
  editingActivity,
  form,
  onFormChange,
  groups,
  products,
  canSave,
  isSaving,
  failure,
  recordChanged,
  onShowLatest,
  onCancelConflict,
  onSave,
  onClose,
}: ActivityEditDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <AdminEntityDialog
      title={editingActivity ? t("activities.editTitle") : t("activities.addTitle")}
      saveLabel={editingActivity ? t("activities.saveChanges") : t("activities.add")}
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
        <ActivityFormFields
          form={form}
          onFormChange={onFormChange}
          groups={groups}
          products={products}
          groupLockedByLeads={(editingActivity?.leadIds.length ?? 0) > 0}
          showErrors={showErrors}
        />
      )}
    </AdminEntityDialog>
  );
}
