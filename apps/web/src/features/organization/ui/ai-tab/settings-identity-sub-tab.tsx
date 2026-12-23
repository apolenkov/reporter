"use client";

import { MAX_FULL_NAME_LENGTH, MAX_SHORT_NAME_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { CheckIcon } from "../../../../shared/ui/settings/settings-tab";
import { useOrgIdentityForm } from "./use-org-identity-form";

// Labelled text input with the hint and a live length counter; the counter
// turns red once the value is past its cap (only reachable from server data —
// typing is capped by maxLength).
function OrgIdentityField({
  id,
  label,
  hint,
  maxLength,
  value,
  isOver,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly maxLength: number;
  readonly value: string;
  readonly isOver: boolean;
  readonly onChange: (next: string) => void;
}) {
  return (
    <Field
      id={id}
      label={label}
      hint={
        <span className="flex w-full items-center justify-between">
          <span>{hint}</span>
          <span className={isOver ? "text-[var(--color-destructive)]" : undefined}>
            {value.length}/{maxLength}
          </span>
        </span>
      }
    >
      <Input
        name={id}
        type="text"
        autoComplete="off"
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

function SaveIdentityRow({
  canSave,
  isSaving,
  isSaved,
  onSave,
}: {
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly isSaved: boolean;
  readonly onSave: () => void;
}) {
  const t = useTranslations("adminOrg");
  return (
    <div className="flex items-center gap-3 pt-2">
      <Button
        type="button"
        onClick={onSave}
        disabled={!canSave && !isSaving}
        busy={isSaving}
        aria-label={isSaving ? undefined : t("identity.saveAria")}
      >
        {isSaving ? t("identity.saving") : t("identity.saveLabel")}
      </Button>
      {isSaved && (
        <span
          className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
          role="status"
          aria-live="polite"
        >
          <CheckIcon />
          {t("identity.saved")}
        </span>
      )}
    </div>
  );
}

type OrgIdentityFormModel = ReturnType<typeof useOrgIdentityForm>;

function IdentityLoadError() {
  const t = useTranslations("adminOrg");
  return (
    <div className="max-w-lg space-y-5">
      <p
        className="text-sm text-[var(--color-destructive)]"
        role="alert"
        data-testid="org-identity-load-error"
      >
        {t("identity.loadError")}
      </p>
    </div>
  );
}

function IdentityLoading() {
  const t = useTranslations("adminOrg");
  return (
    <div className="max-w-lg space-y-5">
      <p
        className="text-sm text-[var(--color-muted-foreground)]"
        role="status"
        aria-busy="true"
        aria-label={t("identity.loading")}
      >
        {t("identity.loading")}
      </p>
    </div>
  );
}

function IdentityFields({ form }: { readonly form: OrgIdentityFormModel }) {
  const t = useTranslations("adminOrg");
  return (
    <fieldset disabled={form.isSaving} className="min-w-0 max-w-4xl space-y-5">
      <p className="max-w-[65ch] text-sm text-[var(--color-muted-foreground)]">
        {t("identity.intro")}
      </p>

      <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <OrgIdentityField
          id="org-short-name"
          label={t("identity.shortNameLabel")}
          hint={t("identity.shortNameHint", { max: MAX_SHORT_NAME_LENGTH })}
          maxLength={MAX_SHORT_NAME_LENGTH}
          value={form.shortName}
          isOver={form.shortNameOver}
          onChange={form.editShortName}
        />

        <OrgIdentityField
          id="org-full-name"
          label={t("identity.fullNameLabel")}
          hint={t("identity.fullNameHint", { max: MAX_FULL_NAME_LENGTH })}
          maxLength={MAX_FULL_NAME_LENGTH}
          value={form.fullName}
          isOver={form.fullNameOver}
          onChange={form.editFullName}
        />
      </div>

      <SaveIdentityRow
        canSave={form.canSave}
        isSaving={form.isSaving}
        isSaved={form.isSaved}
        onSave={form.save}
      />
    </fieldset>
  );
}

export function IdentitySubTab(): JSX.Element {
  const form = useOrgIdentityForm();
  if (form.loadError) return <IdentityLoadError />;
  if (!form.isHydrated) return <IdentityLoading />;
  return <IdentityFields form={form} />;
}
