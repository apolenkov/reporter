"use client";

import { type JSX, useEffect, useId, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { normalize } from "./status-overview-activity-draft";
import {
  ActivityDescriptionField,
  ActivityFieldActions,
  activityFieldErrors,
  ActivityTitleField,
  type StatusOverviewActivityFieldsChange,
  type StatusOverviewActivityFieldsValue,
  useActivityFieldsDraft,
} from "./status-overview-activity-fields";

export type {
  StatusOverviewActivityFieldsChange,
  StatusOverviewActivityFieldsValue,
} from "./status-overview-activity-fields";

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

// Weekly title/description editor for one activity unit in the Overview row
// composer. Keeps local input while a save is pending and never renames the
// catalogue entry: blank resets the field to null (catalogue fallback).
export function StatusOverviewActivityEditor({
  activityId,
  values,
  onChange,
  onPendingChange,
  onClose,
}: {
  readonly activityId: string;
  readonly values: StatusOverviewActivityFieldsValue;
  readonly onChange: (activityId: string, next: StatusOverviewActivityFieldsChange) => void;
  readonly onPendingChange?: ((activityId: string, pending: boolean) => void) | undefined;
  /** Called after Save or Cancel so the parent can close the form. */
  readonly onClose: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const formRef = useRef<HTMLFormElement>(null);
  const warningId = useId();
  useEffect(() => formRef.current?.focus(), []);
  const draft = useActivityFieldsDraft(activityId, values, onPendingChange);
  const errors = activityFieldErrors(draft.title, draft.description, locale);

  return (
    <>
      <form
        ref={formRef}
        tabIndex={-1}
        className="min-w-0 border-t border-[var(--color-border-subtle)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] bg-[color-mix(in_srgb,var(--color-card)_88%,transparent)] px-4 py-3"
        aria-label={t("dr.fn", { name: values.catalogueName })}
        onSubmit={(event) => {
          event.preventDefault();
          if (errors.invalid || draft.stale) return;
          onChange(activityId, {
            titleOverride: normalize(draft.title),
            description: normalize(draft.description),
          });
          draft.markClean();
          onClose();
        }}
      >
        <ActivityFieldsNotice stale={draft.stale} warningId={warningId} />
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <ActivityTitleField
            activityId={activityId}
            value={draft.title}
            placeholder={values.catalogueName}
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
      </form>
      {draft.unloadGuardDialog}
    </>
  );
}
