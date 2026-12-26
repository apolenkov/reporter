"use client";

import type { AppSettings } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { useReportDirty } from "../../../../../shared/hooks/drafts/use-report-dirty";
import { useServerSeededDraft } from "../../../../../shared/hooks/drafts/use-server-seeded-draft";
import { CheckIcon, useUpdateSettingsMut } from "../../../../../shared/ui/settings/settings-tab";
import { timezoneOptionsWith } from "../../../model/timezone-options/timezone-options";

interface RemindersSubTabProps {
  readonly serverSettings: AppSettings;
  readonly onDirtyChange?: (dirty: boolean) => void;
}

function TimezoneGroups({ value }: { readonly value: string }) {
  const locale = useAppLocale();
  return timezoneOptionsWith(value, locale).map((group) => (
    <optgroup key={group.group} label={group.group}>
      {group.zones.map((z) => (
        <option key={z.value} value={z.value}>
          {z.label}
        </option>
      ))}
    </optgroup>
  ));
}

function DefaultTimezoneField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (next: string) => void;
}) {
  const t = useTranslations("adminOps");
  return (
    <Field
      id="default-timezone"
      label={t("reminders.settings.timezoneLabel")}
      hint={t("reminders.settings.timezoneHint")}
    >
      <Select
        name="default-timezone"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <TimezoneGroups value={value} />
      </Select>
    </Field>
  );
}

function useTimezoneSettings({ serverSettings, onDirtyChange }: RemindersSubTabProps) {
  const t = useTranslations("adminOps");
  const { draft, setDraft, markClean, isDirty } = useServerSeededDraft<AppSettings>(serverSettings);
  const updateSettingsMut = useUpdateSettingsMut(t("reminders.settings.toastLabel"));
  const [showSaved, setShowSaved] = useState(false);

  function handleSave() {
    updateSettingsMut.mutate(
      { defaultTimezone: draft.defaultTimezone },
      {
        onSuccess: () => {
          markClean();
          setShowSaved(true);
        },
      },
    );
  }
  const isSaving = updateSettingsMut.isPending;
  const hasChanges = isDirty && draft.defaultTimezone !== serverSettings.defaultTimezone;
  useReportDirty(hasChanges, onDirtyChange);
  const changeTimezone = (defaultTimezone: string) => {
    setShowSaved(false);
    setDraft({ ...draft, defaultTimezone });
  };
  const timezone = draft.defaultTimezone;
  return { timezone, changeTimezone, handleSave, isSaving, hasChanges, showSaved };
}

function SavedNotice() {
  const t = useTranslations("adminOps");
  return (
    <span
      className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
      role="status"
      aria-live="polite"
    >
      <CheckIcon />
      {t("reminders.settings.saved")}
    </span>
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

function SaveRow({
  handleSave,
  isSaving,
  hasChanges,
  showSaved,
}: Readonly<ReturnType<typeof useTimezoneSettings>>) {
  const t = useTranslations("adminOps");
  const noChangesId = useId();
  const showNoChanges = !hasChanges && !isSaving && !showSaved;
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button
        type="button"
        onClick={handleSave}
        disabled={!hasChanges}
        busy={isSaving}
        pendingLabel={t("reminders.settings.saving")}
        aria-label={isSaving ? undefined : t("reminders.settings.saveAria")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {t("reminders.settings.saveLabel")}
      </Button>
      {showNoChanges && <NoChangesHint id={noChangesId} />}
      {showSaved && <SavedNotice />}
    </div>
  );
}

export function RemindersSubTab(props: RemindersSubTabProps): JSX.Element {
  const t = useTranslations("adminOps");
  const settings = useTimezoneSettings(props);

  return (
    <fieldset disabled={settings.isSaving} className="min-w-0 max-w-lg space-y-5">
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("reminders.settings.intro")}
      </p>
      <DefaultTimezoneField value={settings.timezone} onChange={settings.changeTimezone} />
      <SaveRow {...settings} />
    </fieldset>
  );
}
