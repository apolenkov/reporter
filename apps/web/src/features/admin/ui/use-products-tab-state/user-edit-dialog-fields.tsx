"use client";

import type { DbRole } from "@weeklyreport/shared";
import { type FocusEventHandler, type JSX, type SyntheticEvent, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { AdminGroupView } from "../../model/admin-types/admin-types";
import type { UserFormData } from "../../model/timezone-options/user-form";

const LABEL_CLASS = "mb-1 block text-sm font-medium text-[var(--color-foreground)]";

const CONTROL_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--color-brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]";

interface FormBinding {
  readonly form: UserFormData;
  readonly onFormChange: (form: UserFormData) => void;
}

function TextField({
  id,
  label,
  type = "text",
  name,
  autoComplete,
  required,
  value,
  onChange,
  onBlur,
  onInvalid,
  error,
}: {
  readonly id: string;
  readonly label: string;
  readonly type?: "text" | "email";
  readonly name: string;
  readonly autoComplete: string;
  readonly required?: boolean;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur?: FocusEventHandler<HTMLInputElement>;
  readonly onInvalid?: (event: SyntheticEvent<HTMLInputElement>) => void;
  readonly error?: string | undefined;
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        name={name}
        autoComplete={autoComplete}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onInvalid={onInvalid}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        spellCheck={type === "email" ? false : undefined}
        className={CONTROL_CLASS}
      />
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-compact text-[var(--color-destructive)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function emailValidityMessage(
  validity: ValidityState,
  t: AppTranslator<"adminCore">,
): string | undefined {
  if (validity.valid) return undefined;
  if (validity.valueMissing) return t("users.emailRequired");
  return t("users.emailInvalid");
}

function IdentityFields({ form, onFormChange }: FormBinding) {
  const t = useTranslations("adminCore");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const validateEmail = (event: { currentTarget: HTMLInputElement }) => {
    setEmailError(emailValidityMessage(event.currentTarget.validity, t));
  };

  return (
    <>
      <TextField
        id="user-last-name"
        label={t("users.fieldLastName")}
        name="lastName"
        autoComplete="family-name"
        required
        value={form.lastName}
        onChange={(lastName) => onFormChange({ ...form, lastName })}
      />
      <TextField
        id="user-first-name"
        label={t("users.fieldFirstName")}
        name="firstName"
        autoComplete="given-name"
        required
        value={form.firstName}
        onChange={(firstName) => onFormChange({ ...form, firstName })}
      />
      <TextField
        id="user-middle-name"
        label={t("users.fieldMiddleName")}
        name="middleName"
        autoComplete="additional-name"
        value={form.middleName}
        onChange={(middleName) => onFormChange({ ...form, middleName })}
      />
      <TextField
        id="user-position"
        label={t("users.fieldPosition")}
        name="position"
        autoComplete="organization-title"
        value={form.position}
        onChange={(position) => onFormChange({ ...form, position })}
      />
      <TextField
        id="user-email"
        label={t("users.fieldEmail")}
        type="email"
        name="email"
        autoComplete="email"
        required
        value={form.email}
        onChange={(email) => onFormChange({ ...form, email })}
        onBlur={validateEmail}
        onInvalid={validateEmail}
        error={emailError}
      />
    </>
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

function RoleField({
  form,
  onFormChange,
  activeGroups,
  roleLocked,
}: FormBinding & {
  readonly activeGroups: readonly AdminGroupView[];
  readonly roleLocked: boolean;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div>
      <label htmlFor="user-role" className={LABEL_CLASS}>
        {t("users.fieldRole")}
      </label>
      <select
        id="user-role"
        name="role"
        autoComplete="off"
        value={form.role}
        disabled={roleLocked}
        aria-describedby={roleLocked ? "user-role-hint" : undefined}
        onChange={(e) => onFormChange(withRole(form, e.target.value as DbRole, activeGroups))}
        className={CONTROL_CLASS}
      >
        <option value="lead">{common("roles.lead")}</option>
        <option value="head">{common("roles.head")}</option>
        <option value="admin">{common("roles.admin")}</option>
        <option value="viewer">{common("roles.viewer")}</option>
      </select>
      {roleLocked && (
        <p id="user-role-hint" className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {t("users.selfRoleHint")}
        </p>
      )}
    </div>
  );
}

function GroupField({
  form,
  onFormChange,
  groupOptions,
}: FormBinding & { readonly groupOptions: readonly AdminGroupView[] }) {
  const t = useTranslations("adminCore");
  return (
    <div>
      <label htmlFor="user-group" className={LABEL_CLASS}>
        {t("users.fieldOwningGroup")}
      </label>
      <select
        id="user-group"
        name="groupId"
        autoComplete="off"
        required={form.role !== "viewer" && groupOptions.length > 0}
        value={form.groupId ?? ""}
        onChange={(e) => onFormChange({ ...form, groupId: e.target.value })}
        className={CONTROL_CLASS}
        disabled={form.role === "viewer" || groupOptions.length <= 1}
      >
        {form.role === "viewer" && <option value="">{t("users.noOwningGroup")}</option>}
        {form.groupId === null && form.role !== "viewer" && (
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
      </select>
    </div>
  );
}

export function UserEditDialogFields({
  form,
  onFormChange,
  groupOptions,
  activeGroups,
  roleLocked,
}: FormBinding & {
  readonly groupOptions: readonly AdminGroupView[];
  readonly activeGroups: readonly AdminGroupView[];
  readonly roleLocked: boolean;
}): JSX.Element {
  return (
    <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
      <IdentityFields form={form} onFormChange={onFormChange} />
      <RoleField
        form={form}
        onFormChange={onFormChange}
        activeGroups={activeGroups}
        roleLocked={roleLocked}
      />
      <GroupField form={form} onFormChange={onFormChange} groupOptions={groupOptions} />
    </div>
  );
}
