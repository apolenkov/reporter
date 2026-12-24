"use client";

import { shortName } from "@weeklyreport/shared";
import { Checkbox, Input, Select, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import type { GroupFormData } from "../../model/admin-types/group-form";
import {
  AdminEntityDialog,
  useAdminFieldError,
  useMissingValue,
} from "../entity-dialog/admin-entity-dialog";
import { GroupProductsEditor } from "./group-products-editor";

interface GroupEditDialogProps {
  readonly editingGroup: AdminGroupView | null;
  readonly form: GroupFormData;
  readonly onFormChange: (form: GroupFormData) => void;
  readonly headCandidates: readonly AdminUserView[];
  readonly products: readonly AdminProductView[];
  readonly canArchive: boolean;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure: string | undefined;
  readonly recordChanged?: boolean | undefined;
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

// Every field edits one key of the same immutable form value.
type GroupFieldProps = Pick<GroupEditDialogProps, "form" | "onFormChange">;

function GroupLeaderField({
  form,
  onFormChange,
  headCandidates,
}: GroupFieldProps & Pick<GroupEditDialogProps, "headCandidates">) {
  const t = useTranslations("adminCore");
  return (
    <Field
      id="group-leader"
      label={t("groups.fieldLeader")}
      hint={headCandidates.length === 0 ? t("groups.noHeadCandidates") : undefined}
    >
      <Select
        name="headUserId"
        autoComplete="off"
        value={form.headUserId}
        onChange={(e) => {
          onFormChange({ ...form, headUserId: e.target.value });
        }}
      >
        <option value="">{t("groups.noLeaderOption")}</option>
        {headCandidates.map((u) => (
          <option key={u.id} value={u.id}>
            {shortName(u)} ({u.email})
          </option>
        ))}
      </Select>
    </Field>
  );
}

function ArchivedHint({ canArchive }: { readonly canArchive: boolean }) {
  const t = useTranslations("adminCore");
  return (
    <span className="block text-sm">
      <span className="font-medium text-[var(--color-foreground)]">
        {t("groups.fieldArchived")}
      </span>
      <span className="mt-0.5 block text-compact text-[var(--color-muted-foreground)]">
        {canArchive ? t("groups.archivedHintCan") : t("groups.archivedHintLast")}
      </span>
    </span>
  );
}

function ArchivedError({ message }: { readonly message: string | undefined }) {
  if (!message) return null;
  return (
    <p id="group-archived-error" role="alert" className="text-compact text-destructive">
      {message}
    </p>
  );
}

// Only offered when editing: a brand-new group is never born archived.
function GroupArchivedField({
  form,
  onFormChange,
  canArchive,
}: GroupFieldProps & Pick<GroupEditDialogProps, "canArchive">) {
  const serverError = useAdminFieldError("archived");
  const blocked = !canArchive && !form.archived;
  return (
    <div>
      <label className={`flex items-start gap-3${blocked ? "" : " cursor-pointer"}`}>
        <Checkbox
          name="archived"
          checked={form.archived}
          disabled={blocked}
          onChange={(e) => {
            onFormChange({ ...form, archived: e.target.checked });
          }}
          aria-invalid={serverError ? true : undefined}
          aria-describedby={serverError ? "group-archived-error" : undefined}
          className="mt-0.5"
        />
        <ArchivedHint canArchive={canArchive} />
      </label>
      <ArchivedError message={serverError} />
    </div>
  );
}

type GroupFormFieldsProps = Omit<
  GroupEditDialogProps,
  "canSave" | "isSaving" | "failure" | "onSave" | "onClose"
> & { readonly showErrors: boolean };

function GroupNameField({
  form,
  onFormChange,
  error,
}: GroupFieldProps & { error: string | undefined }) {
  const t = useTranslations("adminCore");
  return (
    <Field id="group-name" label={t("groups.fieldName")} required error={error}>
      <Input
        type="text"
        name="groupName"
        autoComplete="off"
        value={form.name}
        onChange={(e) => {
          onFormChange({ ...form, name: e.target.value });
        }}
      />
    </Field>
  );
}

function GroupDescriptionField({ form, onFormChange }: GroupFieldProps) {
  const t = useTranslations("adminCore");
  return (
    <Field id="group-description" label={t("groups.fieldDescription")} markOptional>
      <Textarea
        name="groupDescription"
        autoComplete="off"
        rows={3}
        value={form.description}
        onChange={(e) => {
          onFormChange({ ...form, description: e.target.value });
        }}
      />
    </Field>
  );
}

function GroupFormFields({
  form,
  onFormChange,
  headCandidates,
  products,
  editingGroup,
  canArchive,
  showErrors,
}: GroupFormFieldsProps) {
  const missing = useMissingValue(showErrors);
  const field = { form, onFormChange };
  return (
    <>
      <GroupNameField {...field} error={missing(form.name)} />
      <GroupDescriptionField {...field} />
      <GroupLeaderField {...field} headCandidates={headCandidates} />
      {editingGroup && <GroupArchivedField {...field} canArchive={canArchive} />}
      {editingGroup && (
        <GroupProductsEditor groupId={editingGroup.id} products={products} {...field} />
      )}
    </>
  );
}

export function GroupEditDialog({
  canSave,
  isSaving,
  failure,
  recordChanged,
  onShowLatest,
  onSave,
  onClose,
  ...fields
}: GroupEditDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  const { editingGroup } = fields;
  return (
    <AdminEntityDialog
      title={editingGroup ? t("groups.editTitle") : t("groups.addTitle")}
      saveLabel={editingGroup ? t("groups.saveChanges") : t("groups.addTitle")}
      fieldsLabel={t("groups.fieldsAria")}
      form={fields.form}
      canSave={canSave}
      isSaving={isSaving}
      failure={failure}
      recordChanged={recordChanged}
      onShowLatest={onShowLatest}
      onSave={onSave}
      onClose={onClose}
    >
      {(showErrors) => <GroupFormFields {...fields} showErrors={showErrors} />}
    </AdminEntityDialog>
  );
}
