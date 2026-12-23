"use client";

import { type AppSettings, appSettingsUpdateSchema } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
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
    <Field
      id="notification-from-email"
      label={t("notifications.fromEmailLabel")}
      error={!isValid ? t("notifications.fromEmailInvalid") : undefined}
    >
      <Input
        name="notification-from-email"
        type="email"
        autoComplete="email"
        placeholder={t("notifications.fromEmailPlaceholder")}
        value={value}
        aria-invalid={!isValid}
        onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
      />
    </Field>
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
      <Button
        type="button"
        onClick={onSave}
        disabled={disabled && !isSaving}
        busy={isSaving}
        aria-label={isSaving ? undefined : t("notifications.saveAria")}
      >
        {isSaving ? t("notifications.saving") : t("notifications.saveLabel")}
      </Button>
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
