"use client";

import { type AppSettings, appSettingsUpdateSchema } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Switch } from "@weeklyreport/ui/components/ui/forms/controls";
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

function NotificationReturnedSectionToggle({
  checked,
  onChange,
}: {
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
}) {
  const t = useTranslations("adminOrg");
  const id = useId();
  return (
    <div className="flex min-h-[var(--touch-target-min)] items-start gap-3">
      <Switch
        id={id}
        checked={checked}
        aria-describedby={`${id}-hint`}
        onCheckedChange={onChange}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-[var(--color-foreground)]">
          {t("notifications.returnedSectionLabel")}
        </label>
        <p id={`${id}-hint`} className="text-compact text-[var(--color-muted-foreground)]">
          {t("notifications.returnedSectionHint")}
        </p>
      </div>
    </div>
  );
}

function NotificationSaveRow({
  onSave,
  isSaving,
  disabled,
  showSaved,
  showNoChanges,
}: {
  readonly onSave: () => void;
  readonly isSaving: boolean;
  readonly disabled: boolean;
  readonly showSaved: boolean;
  readonly showNoChanges: boolean;
}) {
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
  onDirtyChange,
}: {
  readonly serverSettings: AppSettings;
  readonly onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const t = useTranslations("adminOrg");
  const { draft, setDraft, markClean, isDirty } = useServerSeededDraft<AppSettings>(serverSettings);
  const [showSaved, setShowSaved] = useState(false);

  const updateSettingsMut = useUpdateSettingsMut(t("notifications.toastLabel"), () => {
    markClean();
    setShowSaved(true);
  });

  const email = normalizedEmail(draft.notificationFromEmail);
  const payload = {
    notificationFromEmail: email,
    notifyLeadOnReturnedSection: draft.notifyLeadOnReturnedSection,
  };
  const isValidEmail = appSettingsUpdateSchema.safeParse(payload).success;
  const hasChanges =
    isDirty &&
    (email !== normalizedEmail(serverSettings.notificationFromEmail) ||
      draft.notifyLeadOnReturnedSection !== serverSettings.notifyLeadOnReturnedSection);

  function handleSave() {
    updateSettingsMut.mutate(payload);
  }
  const isSaving = updateSettingsMut.isPending;
  useReportDirty(hasChanges, onDirtyChange);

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

      <NotificationReturnedSectionToggle
        checked={draft.notifyLeadOnReturnedSection}
        onChange={(notifyLeadOnReturnedSection) => {
          setShowSaved(false);
          setDraft({ ...draft, notifyLeadOnReturnedSection });
        }}
      />

      <NotificationSaveRow
        onSave={handleSave}
        isSaving={isSaving}
        disabled={isSaving || !isValidEmail || !hasChanges}
        showSaved={showSaved}
        showNoChanges={!hasChanges && isValidEmail && !isSaving && !showSaved}
      />
    </fieldset>
  );
}
