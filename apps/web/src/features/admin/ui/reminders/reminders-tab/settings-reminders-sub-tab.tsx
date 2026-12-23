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

function DefaultTimezoneField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (next: string) => void;
}) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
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
        {timezoneOptionsWith(value, locale).map((group) => (
          <optgroup key={group.group} label={group.group}>
            {group.zones.map((z) => (
              <option key={z.value} value={z.value}>
                {z.label}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </Field>
  );
}

export function RemindersSubTab({
  serverSettings,
  onDirtyChange,
}: {
  readonly serverSettings: AppSettings;
  readonly onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const tCommon = useTranslations("common");
  const noChangesId = useId();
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
  const showNoChanges = !hasChanges && !isSaving && !showSaved;
  useReportDirty(hasChanges, onDirtyChange);

  return (
    <fieldset disabled={isSaving} className="min-w-0 max-w-lg space-y-5">
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("reminders.settings.intro")}
      </p>

      <DefaultTimezoneField
        value={draft.defaultTimezone}
        onChange={(defaultTimezone) => {
          setShowSaved(false);
          setDraft({ ...draft, defaultTimezone });
        }}
      />

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Button
          type="button"
          onClick={handleSave}
          disabled={!hasChanges}
          busy={isSaving}
          aria-label={isSaving ? undefined : t("reminders.settings.saveAria")}
          aria-describedby={showNoChanges ? noChangesId : undefined}
        >
          {isSaving ? t("reminders.settings.saving") : t("reminders.settings.saveLabel")}
        </Button>
        {showNoChanges && (
          <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
            {tCommon("actions.noChangesHint")}
          </span>
        )}
        {showSaved && (
          <span
            className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
            role="status"
            aria-live="polite"
          >
            <CheckIcon />
            {t("reminders.settings.saved")}
          </span>
        )}
      </div>
    </fieldset>
  );
}
