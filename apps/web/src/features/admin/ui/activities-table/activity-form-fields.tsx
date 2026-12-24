"use client";

import { Checkbox, Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { type ActivityFormData, toggleLinkedProduct } from "../../model/activity-form";
import type { AdminGroupView, AdminProductView } from "../../model/admin-types/admin-types";
import { useAdminFieldError, useMissingValue } from "../entity-dialog/admin-entity-dialog";

function GroupOptions({
  value,
  groups,
}: {
  readonly value: string | null;
  readonly groups: readonly AdminGroupView[];
}) {
  const t = useTranslations("adminCore");
  return (
    <>
      {value === null && (
        <option value="" disabled>
          {t("activities.selectGroup")}
        </option>
      )}
      {groups.map((group) => (
        <option key={group.id} value={group.id} disabled={group.archived}>
          {group.archived ? t("activities.groupArchivedOption", { name: group.name }) : group.name}
        </option>
      ))}
    </>
  );
}

interface ReportingGroupFieldProps {
  readonly value: string | null;
  readonly onChange: (value: string) => void;
  readonly groups: readonly AdminGroupView[];
  readonly lockedByLeads: boolean;
  readonly error: string | undefined;
}

// The server rejects a group move while leads are attached, so the picker locks
// rather than letting the admin submit into a guaranteed error.
function ReportingGroupField(props: ReportingGroupFieldProps) {
  const { value, onChange, groups, lockedByLeads, error } = props;
  const t = useTranslations("adminCore");
  const serverError = useAdminFieldError("groupId");
  return (
    <Field
      id="activity-group"
      label={t("activities.fieldGroup")}
      required
      error={error ?? serverError}
      hint={lockedByLeads ? <p role="note">{t("activities.groupLockedNote")}</p> : undefined}
    >
      <Select
        name="groupId"
        autoComplete="off"
        value={value ?? ""}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        disabled={lockedByLeads}
      >
        <GroupOptions value={value} groups={groups} />
      </Select>
    </Field>
  );
}

interface FormChangeProps {
  readonly form: ActivityFormData;
  readonly onFormChange: (form: ActivityFormData) => void;
}

function ProductCheckboxList({
  form,
  onFormChange,
  products,
}: FormChangeProps & { readonly products: readonly AdminProductView[] }) {
  const t = useTranslations("adminCore");
  const linkedProductIds: ReadonlySet<string> = new Set(form.linkedProductIds);
  return (
    <ul className="max-h-32 space-y-1 overflow-y-auto pr-1" data-testid="activity-linked-products">
      {products.map((product) => (
        <li key={product.id}>
          <label className="flex cursor-pointer items-center gap-2 rounded-sm px-1 py-0.5 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-muted)]">
            <Checkbox
              name="linkedProductIds"
              checked={linkedProductIds.has(product.id)}
              onChange={(e) => {
                onFormChange(toggleLinkedProduct(form, product.id, e.target.checked));
              }}
              aria-label={t("activities.linkProductAria", { name: product.name })}
            />
            {product.name}
          </label>
        </li>
      ))}
    </ul>
  );
}

function LinkedProductsField(
  props: FormChangeProps & { readonly products: readonly AdminProductView[] },
) {
  const t = useTranslations("adminCore");
  return (
    <fieldset>
      <legend className="text-compact font-semibold text-muted-foreground">
        {t("activities.fieldLinkedProducts")}
      </legend>
      <p className="mb-1 text-compact text-muted-foreground">
        {t("activities.linkedProductsHint")}
      </p>
      {props.products.length === 0 ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {t("activities.noActiveProducts")}
        </p>
      ) : (
        <ProductCheckboxList {...props} />
      )}
    </fieldset>
  );
}

function ActivityNameField({
  form,
  onFormChange,
  error,
}: FormChangeProps & { readonly error: string | undefined }) {
  const t = useTranslations("adminCore");
  return (
    <Field id="activity-name" label={t("activities.fieldName")} required error={error}>
      <Input
        type="text"
        name="activityName"
        autoComplete="off"
        value={form.name}
        onChange={(e) => {
          onFormChange({ ...form, name: e.target.value });
        }}
      />
    </Field>
  );
}

function JiraAccountsField({ form, onFormChange }: FormChangeProps) {
  const t = useTranslations("adminCore");
  return (
    <Field
      id="activity-jira"
      label={t("activities.fieldJira")}
      markOptional
      hint={t("activities.jiraHint")}
    >
      <Input
        type="text"
        name="jiraAccounts"
        autoComplete="off"
        value={form.jiraAccounts}
        onChange={(e) => {
          onFormChange({ ...form, jiraAccounts: e.target.value });
        }}
        placeholder={t("activities.jiraPlaceholder")}
      />
    </Field>
  );
}

interface ActivityFormFieldsProps extends FormChangeProps {
  readonly groups: readonly AdminGroupView[];
  readonly products: readonly AdminProductView[];
  readonly groupLockedByLeads: boolean;
  readonly showErrors: boolean;
}

export function ActivityFormFields({
  form,
  onFormChange,
  groups,
  products,
  groupLockedByLeads,
  showErrors,
}: ActivityFormFieldsProps): JSX.Element {
  const missing = useMissingValue(showErrors);
  return (
    <>
      <ActivityNameField form={form} onFormChange={onFormChange} error={missing(form.name)} />
      <ReportingGroupField
        value={form.groupId}
        onChange={(groupId) => {
          onFormChange({ ...form, groupId });
        }}
        groups={groups}
        lockedByLeads={groupLockedByLeads}
        error={missing(form.groupId)}
      />
      <LinkedProductsField form={form} onFormChange={onFormChange} products={products} />
      <JiraAccountsField form={form} onFormChange={onFormChange} />
    </>
  );
}
