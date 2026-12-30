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
  readonly duplicateName?: boolean;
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
  readonly onSave: () => void;
  readonly onClose: () => void;
}

function OwnerHint({ count }: { readonly count: number }) {
  const t = useTranslations("adminCore");
  return (
    <>
      <p data-testid="lead-product-count">
        {t("products.leadProductCount", { count, max: MAX_PRODUCTS_PER_LEAD })}
      </p>
      {count >= MAX_PRODUCTS_PER_LEAD ? (
        <p
          role="note"
          data-testid="lead-product-overcap"
          className="mt-1 font-medium text-status-at-risk-fg"
        >
          {t("products.leadProductOvercap", { max: MAX_PRODUCTS_PER_LEAD })}
        </p>
      ) : null}
    </>
  );
}

interface OwnerChoiceProps {
  readonly value: string;
  readonly leads: readonly AdminUserView[];
  readonly retainedOwner: AdminUserView | undefined;
}

// A stored owner id that neither active leads nor a retained deactivated
// owner still claims (e.g. a users refetch mid-draft) keeps the select's
// value via a disabled option — otherwise the DOM would silently display
// the first enabled lead while the draft holds the dead id.
function isOwnerMissing({ value, leads, retainedOwner }: OwnerChoiceProps): boolean {
  return value !== "" && !leads.some((lead) => lead.id === value) && retainedOwner?.id !== value;
}

function RetainedOption({ owner }: { readonly owner: AdminUserView }) {
  return (
    <option value={owner.id} disabled>
      {shortName(owner)}
    </option>
  );
}

function OwnerOptions(props: OwnerChoiceProps) {
  const t = useTranslations("adminCore");
  const { value, leads, retainedOwner } = props;
  return (
    <>
      {value === "" && (
        <option value="" disabled>
          {t("products.selectReporter")}
        </option>
      )}
      {/* A deactivated current owner is absent from `leads` (active-only):
          surface it as a disabled retained option so the select keeps the
          stored value instead of presenting another lead as owner. */}
      {retainedOwner !== undefined && <RetainedOption owner={retainedOwner} />}
      {isOwnerMissing(props) && (
        <option value={value} disabled>
          {t("products.unavailableReporter")}
        </option>
      )}
      {leads.map((lead) => (
        <option key={lead.id} value={lead.id}>
          {shortName(lead)}
        </option>
      ))}
    </>
  );
}

interface LeadOwnerFieldProps extends OwnerChoiceProps {
  readonly onChange: (value: string) => void;
  readonly leadProductCount: number;
  readonly error: string | undefined;
}

function LeadOwnerField(props: LeadOwnerFieldProps) {
  const { value, onChange, error } = props;
  const t = useTranslations("adminCore");
  return (
    <Field
      id="product-lead"
      label={t("products.fieldReporter")}
      required
      error={error}
      hint={<OwnerHint count={props.leadProductCount} />}
    >
      <Select
        name="leadId"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <OwnerOptions {...props} />
      </Select>
    </Field>
  );
}

function ProductNameField({
  duplicateName,
  form,
  onFormChange,
  error,
}: Pick<ProductEditDialogProps, "form" | "onFormChange" | "duplicateName"> & {
  readonly error: string | undefined;
}) {
  const t = useTranslations("adminCore");
  return (
    <Field
      id="product-name"
      hint={duplicateName ? t("products.duplicateName") : undefined}
      label={t("products.fieldName")}
      required
      error={error}
    >
      <Input
        type="text"
        name="productName"
        autoComplete="off"
        value={form.name}
        onChange={(e) => {
          onFormChange({ ...form, name: e.target.value });
        }}
      />
    </Field>
  );
}

type ProductFormFieldsProps = Pick<
  ProductEditDialogProps,
  | "form"
  | "onFormChange"
  | "duplicateName"
  | "leads"
  | "retainedOwner"
  | "leadProductCount"
  | "editingProduct"
> & { readonly showErrors: boolean };

function ProductFormFields(props: ProductFormFieldsProps) {
  const { form, onFormChange } = props;
  const missing = useMissingValue(props.showErrors);
  const t = useTranslations("adminCore");
  const names = props.editingProduct?.assignedLeads?.map((lead) => lead.name).join(", ");
  return (
    <>
      <ProductNameField
        duplicateName={Boolean(props.duplicateName)}
        form={form}
        onFormChange={onFormChange}
        error={missing(form.name)}
      />
      {names ? (
        <p className="break-words">{t("products.assignedReporters", { names })}</p>
      ) : (
        <LeadOwnerField
          value={form.leadId}
          onChange={(leadId) => {
            onFormChange({ ...form, leadId });
          }}
          leads={props.leads}
          retainedOwner={props.retainedOwner}
          leadProductCount={props.leadProductCount}
          error={missing(form.leadId)}
        />
      )}
    </>
  );
}

export function ProductEditDialog(props: ProductEditDialogProps): JSX.Element {
  const {
    editingProduct,
    canSave,
    isSaving,
    failure,
    recordChanged,
    onShowLatest,
    onSave,
    onClose,
  } = props;
  const t = useTranslations("adminCore");
  return (
    <AdminEntityDialog
      title={editingProduct ? t("products.editTitle") : t("products.addTitle")}
      saveLabel={editingProduct ? t("products.saveChanges") : t("products.addTitle")}
      fieldsLabel={t("products.fieldsAria")}
      form={props.form}
      canSave={canSave}
      isSaving={isSaving}
      failure={failure}
      recordChanged={recordChanged}
      onShowLatest={onShowLatest}
      onSave={onSave}
      onClose={onClose}
    >
      {(showErrors) => <ProductFormFields {...props} showErrors={showErrors} />}
    </AdminEntityDialog>
  );
}
