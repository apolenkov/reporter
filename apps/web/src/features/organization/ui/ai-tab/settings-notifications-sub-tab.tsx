"use client";

import { type AppSettings, appSettingsUpdateSchema } from "@weeklyreport/shared";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useServerSeededDraft } from "../../../../shared/hooks/drafts/use-server-seeded-draft";
import { CheckIcon, useUpdateSettingsMut } from "../../../../shared/ui/settings/settings-tab";

function NotificationFromEmailField({
  value,
  isValid,
  onChange,
}: {
  readonly value: string;
  readonly isValid: boolean;
  readonly onChange: (next: string | null) => void;
}) {
  const t = useTranslations("adminOrg");
  return (
    <div>
      <label
        htmlFor="notification-from-email"
        className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
      >
        {t("notifications.fromEmailLabel")}
      </label>
      <input
        id="notification-from-email"
        name="notification-from-email"
        type="email"
        autoComplete="email"
        placeholder={t("notifications.fromEmailPlaceholder")}
        value={value}
        aria-invalid={!isValid}
        aria-describedby={!isValid ? "notification-from-email-error" : undefined}
        onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
      />
      {!isValid && (
        <p
          id="notification-from-email-error"
          className="mt-1 text-compact text-[var(--color-destructive)]"
          role="alert"
        >
          {t("notifications.fromEmailInvalid")}
        </p>
      )}
    </div>
  );
}

function NotificationSaveRow({
  onSave,
  isSaving,
  disabled,
  showSaved,
}: {
  readonly onSave: () => void;
  readonly isSaving: boolean;
  readonly disabled: boolean;
  readonly showSaved: boolean;
}) {
  const t = useTranslations("adminOrg");
  return (
    <div className="flex items-center gap-3 pt-2">
      <button
        type="button"
        onClick={onSave}
        disabled={disabled}
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        aria-label={t("notifications.saveAria")}
      >
        {isSaving ? t("notifications.saving") : t("notifications.saveLabel")}
      </button>
      {showSaved && (
        <span
          className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
          role="status"
          aria-live="polite"
        >
          <CheckIcon />
          {t("notifications.saved")}
        </span>
      )}
    </div>
  );
}

export function NotificationsSubTab({
  serverSettings,
}: {
  readonly serverSettings: AppSettings;
}): JSX.Element {
  const t = useTranslations("adminOrg");
  const { draft, setDraft, markClean } = useServerSeededDraft<AppSettings>(serverSettings);
  const [showSaved, setShowSaved] = useState(false);

  const updateSettingsMut = useUpdateSettingsMut(t("notifications.toastLabel"), () => {
    markClean();
    setShowSaved(true);
  });

  const trimmed = draft.notificationFromEmail?.trim() ?? "";
  const payload = { notificationFromEmail: trimmed === "" ? null : trimmed };
  const isValidEmail = appSettingsUpdateSchema.safeParse(payload).success;

  function handleSave() {
    updateSettingsMut.mutate(payload);
  }
  const isSaving = updateSettingsMut.isPending;

  return (
    <fieldset disabled={isSaving} className="min-w-0 max-w-lg space-y-5">
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("notifications.intro")}</p>

      <NotificationFromEmailField
        value={draft.notificationFromEmail ?? ""}
        isValid={isValidEmail}
        onChange={(notificationFromEmail) => {
          setShowSaved(false);
          setDraft({ ...draft, notificationFromEmail });
        }}
      />

      <NotificationSaveRow
        onSave={handleSave}
        isSaving={isSaving}
        disabled={isSaving || !isValidEmail}
        showSaved={showSaved}
      />
    </fieldset>
  );
}
