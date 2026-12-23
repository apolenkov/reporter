"use client";

import { MAX_PRODUCTS_PER_LEAD, shortName } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { ProductFormData } from "../../model/admin-types/product-form";
import { AdminEntityDialog, useMissingValue } from "../entity-dialog/admin-entity-dialog";

interface ProductEditDialogProps {
  readonly editingProduct: AdminProductView | null;
  readonly form: ProductFormData;
  readonly onFormChange: (form: ProductFormData) => void;
  readonly leads: readonly AdminUserView[];
  readonly retainedOwner: AdminUserView | undefined;
  readonly leadProductCount: number;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure: string | undefined;
  readonly recordChanged?: boolean | undefined;
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onCancelConflict?: (() => void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

function LeadOwnerField({
  value,
  onChange,
  leads,
  retainedOwner,
  leadProductCount,
  error,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly leads: readonly AdminUserView[];
  readonly retainedOwner: AdminUserView | undefined;
  readonly leadProductCount: number;
  readonly error: string | undefined;
}) {
  const t = useTranslations("adminCore");
  // A stored owner id that neither active leads nor a retained deactivated
  // owner still claims (e.g. a users refetch mid-draft) keeps the select's
  // value via a disabled option — otherwise the DOM would silently display
  // the first enabled lead while the draft holds the dead id.
  const missingOwner =
    value !== "" && !leads.some((lead) => lead.id === value) && retainedOwner?.id !== value;
  return (
    <Field
      id="product-lead"
      label={t("products.fieldReporter")}
      required
      error={error}
      hint={
        <>
          <p data-testid="lead-product-count">
            {t("products.leadProductCount", {
              count: leadProductCount,
              max: MAX_PRODUCTS_PER_LEAD,
            })}
          </p>
          {leadProductCount >= MAX_PRODUCTS_PER_LEAD ? (
            <p
              role="note"
              data-testid="lead-product-overcap"
              className="mt-1 font-medium text-status-at-risk-fg"
            >
              {t("products.leadProductOvercap", { max: MAX_PRODUCTS_PER_LEAD })}
            </p>
          ) : null}
        </>
      }
    >
      <Select
        name="leadId"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {value === "" && (
          <option value="" disabled>
            {t("products.selectReporter")}
          </option>
        )}
        {/* A deactivated current owner is absent from `leads` (active-only):
            surface it as a disabled retained option so the select keeps the
            stored value instead of presenting another lead as owner. */}
        {retainedOwner !== undefined && (
          <option value={retainedOwner.id} disabled>
            {shortName(retainedOwner)}
          </option>
        )}
        {missingOwner && (
          <option value={value} disabled>
            {t("products.unavailableReporter")}
          </option>
        )}
        {leads.map((lead) => (
          <option key={lead.id} value={lead.id}>
            {shortName(lead)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function ProductFormFields({
  form,
  onFormChange,
  leads,
  retainedOwner,
  leadProductCount,
  showErrors,
}: Pick<
  ProductEditDialogProps,
  "form" | "onFormChange" | "leads" | "retainedOwner" | "leadProductCount"
> & { readonly showErrors: boolean }) {
  const t = useTranslations("adminCore");
  const missing = useMissingValue(showErrors);
  return (
    <>
      <Field id="product-name" label={t("products.fieldName")} required error={missing(form.name)}>
        <Input
          type="text"
          name="productName"
          autoComplete="off"
          value={form.name}
          onChange={(e) => onFormChange({ ...form, name: e.target.value })}
        />
      </Field>
      <LeadOwnerField
        value={form.leadId}
        onChange={(leadId) => onFormChange({ ...form, leadId })}
        leads={leads}
        retainedOwner={retainedOwner}
        leadProductCount={leadProductCount}
        error={missing(form.leadId)}
      />
    </>
  );
}

export function ProductEditDialog({
  editingProduct,
  canSave,
  isSaving,
  failure,
  recordChanged,
  onShowLatest,
  onCancelConflict,
  onSave,
  onClose,
  ...fields
}: ProductEditDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <AdminEntityDialog
      title={editingProduct ? t("products.editTitle") : t("products.addTitle")}
      saveLabel={editingProduct ? t("products.saveChanges") : t("products.addTitle")}
      fieldsLabel={t("products.fieldsAria")}
      form={fields.form}
      canSave={canSave}
      isSaving={isSaving}
      failure={failure}
      recordChanged={recordChanged}
      onShowLatest={onShowLatest}
      onCancelConflict={onCancelConflict}
      onSave={onSave}
      onClose={onClose}
    >
      {(showErrors) => <ProductFormFields {...fields} showErrors={showErrors} />}
    </AdminEntityDialog>
  );
}
