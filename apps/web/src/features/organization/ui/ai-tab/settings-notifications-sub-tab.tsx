"use client";

import { type AppSettings, appSettingsUpdateSchema } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import { useServerSeededDraft } from "../../../../shared/hooks/drafts/use-server-seeded-draft";
import { CheckIcon, useUpdateSettingsMut } from "../../../../shared/ui/settings/settings-tab";

function normalizedEmail(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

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

function SavedMark() {
  const t = useTranslations("adminOrg");
  return (
    <span
      className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
      role="status"
      aria-live="polite"
    >
      <CheckIcon />
      {t("notifications.saved")}
    </span>
  );
}

interface SaveRowProps {
  readonly onSave: () => void;
  readonly isSaving: boolean;
  readonly disabled: boolean;
  readonly showSaved: boolean;
  readonly showNoChanges: boolean;
}

function NotificationSaveRow(props: SaveRowProps) {
  const { onSave, isSaving, disabled, showSaved, showNoChanges } = props;
  const t = useTranslations("adminOrg");
  const tCommon = useTranslations("common");
  const noChangesId = useId();
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button
        type="button"
        onClick={onSave}
        disabled={disabled && !isSaving}
        busy={isSaving}
        aria-label={isSaving ? undefined : t("notifications.saveAria")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {isSaving ? t("notifications.saving") : t("notifications.saveLabel")}
      </Button>
      {showNoChanges && (
        <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
          {tCommon("actions.noChangesHint")}
        </span>
      )}
      {showSaved && <SavedMark />}
    </div>
  );
}

function useNotificationsForm(
  serverSettings: AppSettings,
  onDirtyChange: ((dirty: boolean) => void) | undefined,
) {
  const t = useTranslations("adminOrg");
  const { draft, setDraft, markClean, isDirty } = useServerSeededDraft<AppSettings>(serverSettings);
  const [showSaved, setShowSaved] = useState(false);
  const updateSettingsMut = useUpdateSettingsMut(t("notifications.toastLabel"), () => {
    markClean();
    setShowSaved(true);
  });
  const email = normalizedEmail(draft.notificationFromEmail);
  const payload = { notificationFromEmail: email };
  const isValidEmail = appSettingsUpdateSchema.safeParse(payload).success;
  const hasChanges = isDirty && email !== normalizedEmail(serverSettings.notificationFromEmail);
  const isSaving = updateSettingsMut.isPending;
  useReportDirty(hasChanges, onDirtyChange);
  return {
    value: draft.notificationFromEmail ?? "",
    isValidEmail,
    hasChanges,
    isSaving,
    showSaved,
    change: (notificationFromEmail: string | null) => {
      setShowSaved(false);
      setDraft({ ...draft, notificationFromEmail });
    },
    save: () => updateSettingsMut.mutate(payload),
  };
}

export function NotificationsSubTab({
  serverSettings,
  onDirtyChange,
}: {
  readonly serverSettings: AppSettings;
  readonly onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const t = useTranslations("adminOrg");
  const form = useNotificationsForm(serverSettings, onDirtyChange);
  const { isSaving, isValidEmail, hasChanges, showSaved } = form;
  return (
    <fieldset disabled={isSaving} className="min-w-0 max-w-lg space-y-5">
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("notifications.intro")}</p>
      <NotificationFromEmailField
        value={form.value}
        isValid={isValidEmail}
        onChange={form.change}
      />
      <NotificationSaveRow
        onSave={form.save}
        isSaving={isSaving}
        disabled={isSaving || !isValidEmail || !hasChanges}
        showSaved={showSaved}
        showNoChanges={!hasChanges && isValidEmail && !isSaving && !showSaved}
      />
    </fieldset>
  );
}
