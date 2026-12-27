"use client";

import { MAX_FULL_NAME_LENGTH, MAX_SHORT_NAME_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { type JSX, type KeyboardEvent, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import { LoadProblem } from "../../../../shared/ui/feedback/stale-data/load-problem";
import { Form } from "../../../../shared/ui/forms/form/form";
import { CheckIcon } from "../../../../shared/ui/settings/settings-tab";
import { useOrgIdentityForm } from "./use-org-identity-form";

interface OrgIdentityFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly maxLength: number;
  readonly value: string;
  readonly isOver: boolean;
  readonly error: string | undefined;
  readonly onChange: (next: string) => void;
  /** Multi-line growing control: on narrow screens a long value stays readable whole. */
  readonly multiline?: boolean;
}

// The control matches the single-line Input everywhere; a short value stays one line
// (md:min-h-9 pins that height on wide screens), a long one is visible whole: it grows
// with the value up to ten lines at every width — 200 characters fit at 320px — then scrolls.
const GROWING_FIELD_CLASS =
  "min-w-0 rounded-md border border-input bg-card px-3 py-1.5 text-foreground " +
  "transition-colors placeholder:text-muted-foreground disabled:cursor-not-allowed " +
  "disabled:opacity-(--opacity-disabled) aria-invalid:border-destructive " +
  "max-h-[10lh] md:min-h-9";

// Enter saves like it did on the input; a line break must never reach the value,
// so pasted or dropped breaks become the spaces between the words they split.
function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

function withoutLineBreaks(value: string): string {
  return value.replaceAll(/[\r\n]+/g, " ");
}

// The field's control: the single-line Input, or the shared growing textarea
// when multiline; both strip line breaks before the value is stored.
function PlainIdentityControl({ id, maxLength, value, onChange }: OrgIdentityControlProps) {
  return (
    <Input
      name={id}
      type="text"
      autoComplete="off"
      maxLength={maxLength}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

function GrowingIdentityControl({ id, maxLength, value, onChange }: OrgIdentityControlProps) {
  return (
    <GrowingTextarea
      name={id}
      autoComplete="off"
      maxLength={maxLength}
      value={value}
      className={GROWING_FIELD_CLASS}
      onChange={(e) => {
        onChange(withoutLineBreaks(e.target.value));
      }}
      onKeyDown={submitOnEnter}
    />
  );
}

type OrgIdentityControlProps = Pick<
  OrgIdentityFieldProps,
  "id" | "maxLength" | "value" | "onChange"
>;

function IdentityControl({ multiline = false, ...control }: OrgIdentityFieldProps) {
  return multiline ? (
    <GrowingIdentityControl {...control} />
  ) : (
    <PlainIdentityControl {...control} />
  );
}

function CountedHint({
  hint,
  length,
  maxLength,
  isOver,
}: Pick<OrgIdentityFieldProps, "hint" | "maxLength" | "isOver"> & { readonly length: number }) {
  return (
    <span className="flex w-full items-center justify-between">
      <span>{hint}</span>
      <span className={isOver ? "text-[var(--color-destructive)]" : undefined}>
        {length}/{maxLength}
      </span>
    </span>
  );
}

// Labelled text input with the hint and a live length counter; the counter
// turns red once the value is past its cap (only reachable from server data —
// typing is capped by maxLength).
function OrgIdentityField(props: OrgIdentityFieldProps) {
  return (
    <Field
      id={props.id}
      label={props.label}
      required
      error={props.error}
      hint={
        <CountedHint
          hint={props.hint}
          length={props.value.length}
          maxLength={props.maxLength}
          isOver={props.isOver}
        />
      }
    >
      <IdentityControl {...props} />
    </Field>
  );
}

function NoChangesHint({ id }: { readonly id: string }) {
  const tCommon = useTranslations("common");
  return (
    <span id={id} className="text-compact text-[var(--color-muted-foreground)]">
      {tCommon("actions.noChangesHint")}
    </span>
  );
}

function SavedMark() {
  const t = useTranslations("adminOrg");
  return (
    <span
      className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
      role="status"
      aria-live="polite"
    >
      <CheckIcon />
      {t("identity.saved")}
    </span>
  );
}

interface SaveIdentityRowProps {
  readonly isOver: boolean;
  readonly hasChanges: boolean;
  readonly isSaving: boolean;
  readonly isSaved: boolean;
}

function SaveIdentityRow(props: SaveIdentityRowProps) {
  const { isOver, hasChanges, isSaving, isSaved } = props;
  const t = useTranslations("adminOrg");
  const noChangesId = useId();
  const showNoChanges = !hasChanges && !isSaving && !isSaved;
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button
        type="submit"
        disabled={(!hasChanges || isOver) && !isSaving}
        busy={isSaving}
        pendingLabel={t("identity.saving")}
        aria-label={isSaving ? undefined : t("identity.saveAria")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {t("identity.saveLabel")}
      </Button>
      {showNoChanges && <NoChangesHint id={noChangesId} />}
      {isSaved && <SavedMark />}
    </div>
  );
}

type OrgIdentityFormModel = ReturnType<typeof useOrgIdentityForm>;

// A first load that failed shows an error, a failed refresh a notice above the form.
function IdentityLoadProblem({ query }: { readonly query: OrgIdentityFormModel["query"] }) {
  const t = useTranslations("adminOrg");
  return <LoadProblem query={query} title={t("identity.loadError")} />;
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

interface IdentityInputProps {
  readonly form: OrgIdentityFormModel;
  readonly tried: boolean;
}

function useMissingIdentity(tried: boolean): (value: string) => string | undefined {
  const tCommon = useTranslations("common");
  return (value) => (tried && !value.trim() ? tCommon("requiredField") : undefined);
}

function IdentityInputs({ form, tried }: IdentityInputProps) {
  const t = useTranslations("adminOrg");
  const missing = useMissingIdentity(tried);
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <OrgIdentityField
        id="org-short-name"
        label={t("identity.shortNameLabel")}
        hint={t("identity.shortNameHint", { max: MAX_SHORT_NAME_LENGTH })}
        maxLength={MAX_SHORT_NAME_LENGTH}
        value={form.shortName}
        isOver={form.shortNameOver}
        error={missing(form.shortName)}
        onChange={form.editShortName}
      />
      <OrgIdentityField
        id="org-full-name"
        label={t("identity.fullNameLabel")}
        hint={t("identity.fullNameHint", { max: MAX_FULL_NAME_LENGTH })}
        maxLength={MAX_FULL_NAME_LENGTH}
        value={form.fullName}
        isOver={form.fullNameOver}
        error={missing(form.fullName)}
        onChange={form.editFullName}
        multiline
      />
    </div>
  );
}

function IdentityFields({ form }: { readonly form: OrgIdentityFormModel }) {
  const t = useTranslations("adminOrg");
  const [tried, setTried] = useState(false);
  return (
    <Form
      onSubmit={() => {
        setTried(true);
        if (form.canSave) form.save();
      }}
    >
      <fieldset disabled={form.isSaving} className="min-w-0 max-w-4xl space-y-5">
        <p className="max-w-[65ch] text-sm text-[var(--color-muted-foreground)]">
          {t("identity.intro")}
        </p>

        <IdentityInputs form={form} tried={tried} />

        <SaveIdentityRow
          isOver={form.shortNameOver || form.fullNameOver}
          hasChanges={form.hasChanges}
          isSaving={form.isSaving}
          isSaved={form.isSaved}
        />
      </fieldset>
    </Form>
  );
}

export function IdentitySubTab({
  onDirtyChange,
}: {
  readonly onDirtyChange?: (dirty: boolean) => void;
} = {}): JSX.Element {
  const form = useOrgIdentityForm();
  useReportDirty(form.hasChanges, onDirtyChange);
  if (form.loadError) {
    return (
      <div className="max-w-lg" data-testid="org-identity-load-error">
        <IdentityLoadProblem query={form.query} />
      </div>
    );
  }
  if (!form.isHydrated) return <IdentityLoading />;
  return (
    <div className="space-y-4">
      <IdentityLoadProblem query={form.query} />
      <IdentityFields form={form} />
    </div>
  );
}
