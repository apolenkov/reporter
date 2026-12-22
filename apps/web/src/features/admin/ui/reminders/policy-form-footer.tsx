"use client";

import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { PolicyFormState } from "../../model/admin-types/reminders-form-state";

interface PolicyFormFooterProps {
  readonly form: PolicyFormState;
  readonly editing: boolean;
  readonly isSaving: boolean;
  readonly validityValid: boolean;
  // Why Save is blocked; shown verbatim as the inline hint when invalid.
  readonly validityReason?: string | null | undefined;
  readonly onChange: (next: PolicyFormState | ((prev: PolicyFormState) => PolicyFormState)) => void;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

function ActiveToggle({ form, onChange }: Pick<PolicyFormFooterProps, "form" | "onChange">) {
  const t = useTranslations("adminOps");
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        name="reminder-active"
        autoComplete="off"
        checked={form.active}
        onChange={(e) => onChange((prev) => ({ ...prev, active: e.target.checked }))}
      />
      <span>{t("reminders.form.activeLabel")}</span>
    </label>
  );
}

function saveButtonLabel(
  isSaving: boolean,
  editing: boolean,
  t: AppTranslator<"adminOps">,
): string {
  if (isSaving) return t("reminders.form.saving");
  if (editing) return t("reminders.form.saveChanges");
  return t("reminders.form.createReminder");
}

function PolicyFormActions({
  editing,
  isSaving,
  validityValid,
  validityReason,
  onCancel,
  onSave,
}: Omit<PolicyFormFooterProps, "form" | "onChange">) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
      {!validityValid && validityReason && (
        <span
          data-testid="policy-validity-hint"
          className="text-compact text-[var(--color-destructive)]"
        >
          {validityReason}
        </span>
      )}
      <button
        type="button"
        onClick={onCancel}
        disabled={isSaving}
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {common("actions.cancel")}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isSaving || !validityValid}
        data-testid="policy-save-button"
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saveButtonLabel(isSaving, editing, t)}
      </button>
    </div>
  );
}

export function PolicyFormFooter({
  form,
  onChange,
  editing,
  isSaving,
  validityValid,
  validityReason,
  onCancel,
  onSave,
}: PolicyFormFooterProps): JSX.Element {
  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-[var(--color-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
      <ActiveToggle form={form} onChange={onChange} />
      <PolicyFormActions
        editing={editing}
        isSaving={isSaving}
        validityValid={validityValid}
        validityReason={validityReason}
        onCancel={onCancel}
        onSave={onSave}
      />
    </div>
  );
}
