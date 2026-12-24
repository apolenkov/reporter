"use client";

import type { AppSettings } from "@weeklyreport/shared";
import type { Dispatch, SetStateAction } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  NumberField,
  ToggleField,
  WorkingDaysField,
} from "../report-history-toolbar/settings-periods-field-controls";
import * as fieldLimits from "../report-history-toolbar/settings-periods-fields-base-helpers";

interface FieldGroupProps {
  readonly draft: AppSettings;
  readonly setDraft: Dispatch<SetStateAction<AppSettings>>;
  readonly onValidityChange?: ((id: string, valid: boolean) => void) | undefined;
}

// Shell owns draft/Save; this component only renders the field group.
export function PeriodBaseFields({
  draft,
  setDraft,
  onValidityChange,
}: FieldGroupProps): JSX.Element {
  return (
    <>
      <PeriodShapeFields
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
      <SubmissionWindowFields
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
      <PublicationFields
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
    </>
  );
}

function PeriodLengthField({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <NumberField
      id="period-length-days"
      label={t("settings.periodLengthLabel")}
      bounds={fieldLimits.PERIOD_LENGTH_DAYS}
      value={draft.periodLengthDays}
      onChange={(periodLengthDays) => {
        setDraft((current) => ({ ...current, periodLengthDays }));
      }}
      {...(onValidityChange === undefined ? {} : { onValidityChange })}
      hint={t("settings.periodLengthHint", {
        min: fieldLimits.PERIOD_LENGTH_DAYS.min,
        max: fieldLimits.PERIOD_LENGTH_DAYS.max,
      })}
    />
  );
}

// When a period starts, how long it runs, and whether the next one is created
// automatically.
function PeriodShapeFields({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <>
      <PeriodLengthField
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />

      <WorkingDaysField
        value={draft.workingDays}
        onChange={(workingDays) => {
          setDraft((current) => ({ ...current, workingDays }));
        }}
      />

      <ToggleField
        name="auto-create-periods"
        title={t("settings.autoCreateTitle")}
        description={t("settings.autoCreateDescription")}
        checked={draft.autoCreatePeriods}
        onChange={(autoCreatePeriods) => {
          setDraft((current) => ({ ...current, autoCreatePeriods }));
        }}
      />
    </>
  );
}

function DeadlineDaysField({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <NumberField
      id="deadline-days"
      label={t("settings.deadlineDaysLabel")}
      bounds={fieldLimits.DEFAULT_DEADLINE_DAYS}
      value={draft.defaultDeadlineDays}
      onChange={(defaultDeadlineDays) => {
        setDraft((current) => ({ ...current, defaultDeadlineDays }));
      }}
      {...(onValidityChange === undefined ? {} : { onValidityChange })}
      hint={t("settings.deadlineDaysHint", {
        min: fieldLimits.DEFAULT_DEADLINE_DAYS.min,
        max: fieldLimits.DEFAULT_DEADLINE_DAYS.max,
      })}
    />
  );
}

function GracePeriodField({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <NumberField
      id="grace-period-hours"
      label={t("settings.graceHoursLabel")}
      bounds={fieldLimits.GRACE_PERIOD_HOURS}
      value={draft.gracePeriodHours}
      onChange={(gracePeriodHours) => {
        setDraft((current) => ({ ...current, gracePeriodHours }));
      }}
      {...(onValidityChange === undefined ? {} : { onValidityChange })}
      hint={t("settings.graceHoursHint", {
        min: fieldLimits.GRACE_PERIOD_HOURS.min,
        max: fieldLimits.GRACE_PERIOD_HOURS.max,
      })}
    />
  );
}

// How late a submission is still accepted: the deadline itself, the always-on
// grace window, and what happens after it.
function SubmissionWindowFields({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <>
      <DeadlineDaysField
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />

      <GracePeriodField
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />

      <ToggleField
        name="allow-late-submissions"
        title={t("settings.allowLateTitle")}
        description={t("settings.allowLateDescription")}
        checked={draft.allowLateSubmissions}
        onChange={(allowLateSubmissions) => {
          setDraft((current) => ({ ...current, allowLateSubmissions }));
        }}
      />
    </>
  );
}

function ArchiveWeeksField({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <NumberField
      id="auto-archive-weeks"
      label={t("settings.autoArchiveLabel")}
      bounds={fieldLimits.AUTO_ARCHIVE_WEEKS}
      value={draft.autoArchiveWeeksAfterPublish}
      onChange={(autoArchiveWeeksAfterPublish) => {
        setDraft((current) => ({ ...current, autoArchiveWeeksAfterPublish }));
      }}
      {...(onValidityChange === undefined ? {} : { onValidityChange })}
      hint={t("settings.autoArchiveHint", {
        min: fieldLimits.AUTO_ARCHIVE_WEEKS.min,
        max: fieldLimits.AUTO_ARCHIVE_WEEKS.max,
      })}
    />
  );
}

// What publishes automatically once the window closes, and when a published
// period drops out of the default views.
function PublicationFields({ draft, setDraft, onValidityChange }: FieldGroupProps) {
  const t = useTranslations("adminPeriod");
  return (
    <>
      <ToggleField
        name="auto-publish-after-deadline"
        title={t("settings.autoPublishTitle")}
        description={t.rich("settings.autoPublishDescription", {
          code: (chunks) => <code>{chunks}</code>,
        })}
        checked={draft.autoPublishAfterDeadline}
        onChange={(autoPublishAfterDeadline) => {
          setDraft((current) => ({ ...current, autoPublishAfterDeadline }));
        }}
      />

      <ArchiveWeeksField
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
    </>
  );
}
