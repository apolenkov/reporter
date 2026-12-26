"use client";

import { type JSX, type RefObject, useEffect, useId, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useBlockHeldPastes } from "../overview-record-context/held-pastes";
import { normalize } from "./status-overview-activity-draft";
import {
  ActivityDescriptionField,
  ActivityFieldActions,
  type ActivityFieldErrors,
  activityFieldErrors,
  ActivityTitleField,
  type StatusOverviewActivityFieldsChange,
  type StatusOverviewActivityFieldsValue,
} from "./status-overview-activity-fields";
import { type ActivityFieldsDraft, useActivityFieldsDraft } from "./use-activity-fields-draft";

export type { StatusOverviewActivityFieldsChange } from "./status-overview-activity-fields";

function ActivityFieldsNotice({
  stale,
  warningId,
}: {
  readonly stale: boolean;
  readonly warningId: string;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return stale ? (
    <p id={warningId} role="alert" className="text-sm leading-4 text-[var(--color-destructive)]">
      {t("dr.s")}
    </p>
  ) : (
    <p
      key="weekly-fields-caption"
      className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-muted-foreground)]"
    >
      {t("dr.c")}
    </p>
  );
}

function ActivityFieldsPair({
  activityId,
  placeholder,
  draft,
  errors,
}: {
  readonly activityId: string;
  readonly placeholder: string;
  readonly draft: ActivityFieldsDraft;
  readonly errors: ActivityFieldErrors;
}) {
  return (
    <div className="mt-2 grid gap-2 md:grid-cols-2">
      <ActivityTitleField
        activityId={activityId}
        value={draft.title}
        placeholder={placeholder}
        error={errors.titleError}
        onChange={draft.editTitle}
      />
      <ActivityDescriptionField
        activityId={activityId}
        value={draft.description}
        error={errors.descriptionError}
        onChange={draft.editDescription}
      />
    </div>
  );
}

interface StatusOverviewActivityEditorProps {
  readonly activityId: string;
  readonly values: StatusOverviewActivityFieldsValue;
  readonly onChange: (activityId: string, next: StatusOverviewActivityFieldsChange) => void;
  readonly onPendingChange?: ((activityId: string, pending: boolean) => void) | undefined;
  /** Called after Save or Cancel so the parent can close the form. */
  readonly onClose: () => void;
}

interface ActivityFormProps extends StatusOverviewActivityEditorProps {
  readonly draft: ActivityFieldsDraft;
  readonly errors: ActivityFieldErrors;
}

function saveActivityFields({
  activityId,
  draft,
  errors,
  onChange,
  onClose,
}: ActivityFormProps): void {
  if (errors.invalid || draft.stale) return;
  onChange(activityId, {
    titleOverride: normalize(draft.title),
    description: normalize(draft.description),
  });
  draft.markClean();
  onClose();
}

function FormActions({
  activityId,
  draft,
  errors,
  onClose,
  warningId,
}: ActivityFormProps & { readonly warningId: string }) {
  return (
    <ActivityFieldActions
      activityId={activityId}
      dirty={draft.dirty}
      invalid={errors.invalid || draft.stale}
      descriptionId={draft.stale ? warningId : undefined}
      onCancel={() => {
        draft.cancel();
        onClose();
      }}
      onReset={draft.reset}
    />
  );
}

function ActivityFieldsForm({
  formRef,
  ...props
}: ActivityFormProps & { readonly formRef: RefObject<HTMLFormElement | null> }) {
  const { activityId, values, draft, errors } = props;
  const t = useTranslations("leadOverview");
  const warningId = useId();
  return (
    <form
      ref={formRef}
      tabIndex={-1}
      className="min-w-0 border-t border-[var(--color-border-subtle)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] bg-[color-mix(in_srgb,var(--color-card)_88%,transparent)] px-4 py-3"
      aria-label={t("dr.fn", { name: values.catalogueName })}
      onSubmit={(event) => {
        event.preventDefault();
        saveActivityFields(props);
      }}
    >
      <ActivityFieldsNotice stale={draft.stale} warningId={warningId} />
      <ActivityFieldsPair {...{ activityId, draft, errors }} placeholder={values.catalogueName} />
      <FormActions {...props} warningId={warningId} />
    </form>
  );
}

// Weekly title/description editor for one activity unit in the Overview row
// composer. Keeps local input while a save is pending and never renames the
// catalogue entry: blank resets the field to null (catalogue fallback).
export function StatusOverviewActivityEditor(
  props: StatusOverviewActivityEditorProps,
): JSX.Element {
  useBlockHeldPastes();
  const { activityId, values, onPendingChange } = props;
  const locale = useAppLocale();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => formRef.current?.focus(), []);
  const draft = useActivityFieldsDraft(activityId, values, onPendingChange);
  const errors = activityFieldErrors(draft.title, draft.description, locale);

  return (
    <>
      <ActivityFieldsForm {...props} formRef={formRef} draft={draft} errors={errors} />
      {draft.unloadGuardDialog}
    </>
  );
}
