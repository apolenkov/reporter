"use client";

import type { AppSettings } from "@weeklyreport/shared";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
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
    <div>
      <label
        htmlFor="default-timezone"
        className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
      >
        {t("reminders.settings.timezoneLabel")}
      </label>
      <select
        id="default-timezone"
        name="default-timezone"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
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
      </select>
      <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
        {t("reminders.settings.timezoneHint")}
      </p>
    </div>
  );
}

export function RemindersSubTab({
  serverSettings,
}: {
  readonly serverSettings: AppSettings;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const { draft, setDraft, markClean } = useServerSeededDraft<AppSettings>(serverSettings);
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

      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t("reminders.settings.saveAria")}
        >
          {isSaving ? t("reminders.settings.saving") : t("reminders.settings.saveLabel")}
        </button>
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
