"use client";

import type { DbRole } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminGroupView } from "../../model/admin-types/admin-types";
import { emailProblem, type UserFormData } from "../../model/timezone-options/user-form";
import { useAdminFieldError, useMissingValue } from "../entity-dialog/admin-entity-dialog";

interface FormBinding {
  readonly form: UserFormData;
  readonly onFormChange: (form: UserFormData) => void;
}

type ErrorVisibility = Readonly<{ showErrors: boolean }>;

const NAME_FIELDS = [
  { key: "lastName", id: "user-last-name", autoComplete: "family-name", required: true },
  { key: "firstName", id: "user-first-name", autoComplete: "given-name", required: true },
  { key: "middleName", id: "user-middle-name", autoComplete: "additional-name", required: false },
  { key: "position", id: "user-position", autoComplete: "organization-title", required: false },
] as const;

const NAME_LABELS = {
  lastName: "users.fieldLastName",
  firstName: "users.fieldFirstName",
  middleName: "users.fieldMiddleName",
  position: "users.fieldPosition",
} as const;

function NameFields({ form, onFormChange, showErrors }: FormBinding & ErrorVisibility) {
  const t = useTranslations("adminCore");
  const missing = useMissingValue(showErrors);
  return NAME_FIELDS.map(({ key, id, autoComplete, required }) => (
    <Field
      key={key}
      id={id}
      label={t(NAME_LABELS[key])}
      required={required}
      markOptional
      error={required ? missing(form[key]) : undefined}
    >
      <Input
        type="text"
        name={key}
        autoComplete={autoComplete}
        value={form[key]}
        onChange={(e) => {
          onFormChange({ ...form, [key]: e.target.value });
        }}
      />
    </Field>
  ));
}

type EmailProps = FormBinding & ErrorVisibility & { readonly duplicateEmail: boolean };
function EmailField({ form, onFormChange, showErrors, duplicateEmail }: EmailProps) {
  const t = useTranslations("adminCore");
  const duplicate = duplicateEmail ? t("users.duplicateEmail") : undefined;
  const serverError = useAdminFieldError("email") ?? duplicate;
  const [visited, setVisited] = useState(false);
  const problem = showErrors || visited ? emailProblem(form.email) : null;
  return (
    <Field
      id="user-email"
      label={t("users.fieldEmail")}
      required
      error={problem ? t(`users.${problem}`) : serverError}
    >
      <Input
        type="email"
        name="email"
        autoComplete="email"
        spellCheck={false}
        value={form.email}
        onChange={(e) => {
          onFormChange({ ...form, email: e.target.value });
        }}
        onBlur={() => {
          setVisited(true);
        }}
      />
    </Field>
  );
}

// A viewer owns no group; any other role keeps its assignment or selects the
// first active group, so a new user never receives an archived fallback.
function withRole(
  form: UserFormData,
  role: DbRole,
  activeGroups: readonly AdminGroupView[],
): UserFormData {
  return {
    ...form,
    role,
    groupId: role === "viewer" ? null : (form.groupId ?? activeGroups[0]?.id ?? null),
  };
}

function RoleOptions() {
  const common = useTranslations("common");
  return (
    <>
      <option value="lead">{common("roles.lead")}</option>
      <option value="head">{common("roles.head")}</option>
      <option value="admin">{common("roles.admin")}</option>
      <option value="viewer">{common("roles.viewer")}</option>
    </>
  );
}

type RoleFieldProps = FormBinding & {
  readonly activeGroups: readonly AdminGroupView[];
  readonly roleLocked: boolean;
};

function RoleField({ form, onFormChange, activeGroups, roleLocked }: RoleFieldProps) {
  const t = useTranslations("adminCore");
  const serverError = useAdminFieldError("role");
  return (
    <Field
      id="user-role"
      label={t("users.fieldRole")}
      hint={roleLocked ? t("users.selfRoleHint") : undefined}
      error={serverError}
    >
      <Select
        name="role"
        autoComplete="off"
        value={form.role}
        disabled={roleLocked}
        onChange={(e) => {
          onFormChange(withRole(form, e.target.value as DbRole, activeGroups));
        }}
      >
        <RoleOptions />
      </Select>
    </Field>
  );
}

type GroupChoicesProps = Pick<FormBinding, "form"> & {
  readonly groupOptions: readonly AdminGroupView[];
};

function GroupChoices({ form, groupOptions }: GroupChoicesProps) {
  const t = useTranslations("adminCore");
  const isViewer = form.role === "viewer";
  return (
    <>
      {isViewer && <option value="">{t("users.noOwningGroup")}</option>}
      {form.groupId === null && !isViewer && (
        <option value="" disabled>
          {t("users.selectGroup")}
        </option>
      )}
      {groupOptions.length === 0 && <option value="">{t("users.noActiveGroups")}</option>}
      {groupOptions.map((group) => (
        <option key={group.id} value={group.id}>
          {group.archived ? t("users.groupArchivedOption", { name: group.name }) : group.name}
        </option>
      ))}
    </>
  );
}

function GroupField({
  form,
  onFormChange,
  groupOptions,
  showErrors,
}: FormBinding & ErrorVisibility & GroupChoicesProps) {
  const t = useTranslations("adminCore");
  const missing = useMissingValue(showErrors);
  const serverError = useAdminFieldError("groupId");
  const isViewer = form.role === "viewer";
  const error = isViewer ? undefined : (missing(form.groupId) ?? serverError);
  return (
    <Field id="user-group" label={t("users.fieldOwningGroup")} required={!isViewer} error={error}>
      <Select
        name="groupId"
        autoComplete="off"
        value={form.groupId ?? ""}
        onChange={(e) => {
          onFormChange({ ...form, groupId: e.target.value });
        }}
        disabled={isViewer || groupOptions.length <= 1}
      >
        <GroupChoices form={form} groupOptions={groupOptions} />
      </Select>
    </Field>
  );
}

type UserEditDialogFieldsProps = FormBinding &
  ErrorVisibility & {
    readonly duplicateEmail?: boolean;
    readonly groupOptions: readonly AdminGroupView[];
    readonly activeGroups: readonly AdminGroupView[];
    readonly roleLocked: boolean;
  };

export function UserEditDialogFields({
  duplicateEmail = false,
  form,
  onFormChange,
  groupOptions,
  activeGroups,
  roleLocked,
  showErrors,
}: UserEditDialogFieldsProps): JSX.Element {
  const binding = { form, onFormChange };
  return (
    <>
      <NameFields {...binding} showErrors={showErrors} />
      <EmailField duplicateEmail={duplicateEmail} {...binding} showErrors={showErrors} />
      <RoleField {...binding} activeGroups={activeGroups} roleLocked={roleLocked} />
      <GroupField {...binding} groupOptions={groupOptions} showErrors={showErrors} />
    </>
  );
}
