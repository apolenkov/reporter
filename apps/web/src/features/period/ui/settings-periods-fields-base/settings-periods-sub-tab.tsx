"use client";

import type { AppSettings } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { Dispatch, SetStateAction } from "react";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import { useServerSeededDraft } from "../../../../shared/hooks/drafts/use-server-seeded-draft";
import { CheckIcon, useUpdateSettingsMut } from "../../../../shared/ui/settings/settings-tab";
import { PeriodBaseFields } from "./settings-periods-fields-base";
import { PeriodCycleFields } from "./settings-periods-fields-cycle";

function UnifiedActivityViewToggle({
  checked,
  onCheckedChange,
}: {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}) {
  const t = useTranslations("adminPeriod");
  return (
    <label className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-sm text-[var(--color-foreground)]">
      <input
        name="unified-activity-view"
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className="mt-1 h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-brand-accent)]"
      />
      <span>
        <span className="block font-medium">{t("settings.unifiedViewTitle")}</span>
        <span className="block text-xs text-[var(--color-muted-foreground)]">
          {t("settings.unifiedViewDescription")}
        </span>
      </span>
    </label>
  );
}

function SavedNotice() {
  const t = useTranslations("adminPeriod");
  return (
    <span
      className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
      role="status"
      aria-live="polite"
    >
      <CheckIcon />
      {t("settings.saved")}
    </span>
  );
}

interface SavePeriodPolicyRowProps {
  readonly isSaving: boolean;
  readonly isSaved: boolean;
  readonly disabled: boolean;
  readonly showNoChanges: boolean;
  readonly onSave: () => void;
}

function SavePeriodPolicyRow(props: SavePeriodPolicyRowProps) {
  const { isSaving, isSaved, disabled, showNoChanges, onSave } = props;
  const t = useTranslations("adminPeriod");
  const tCommon = useTranslations("common");
  const noChangesId = useId();
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button
        type="button"
        size="touch"
        onClick={onSave}
        busy={isSaving}
        disabled={disabled}
        aria-label={isSaving ? undefined : t("settings.saveAria")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {isSaving ? t("settings.saving") : t("settings.saveLabel")}
      </Button>
      {showNoChanges && (
        <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
          {tCommon("actions.noChangesHint")}
        </span>
      )}
      {isSaved && <SavedNotice />}
    </div>
  );
}

// PATCH shape — only this sub-tab's fields. Brand identity lives on Organization.
function toPeriodPolicyPatch(draft: AppSettings) {
  return {
    autoCreatePeriods: draft.autoCreatePeriods,
    defaultDeadlineDays: draft.defaultDeadlineDays,
    periodLengthDays: draft.periodLengthDays,
    workingDays: draft.workingDays,
    gracePeriodHours: draft.gracePeriodHours,
    allowLateSubmissions: draft.allowLateSubmissions,
    autoPublishAfterDeadline: draft.autoPublishAfterDeadline,
    autoArchiveWeeksAfterPublish: draft.autoArchiveWeeksAfterPublish,
    deadlineTime: draft.deadlineTime,
    allowReopenAfterPublish: draft.allowReopenAfterPublish,
    reopenWindowHours: draft.reopenWindowHours,
    unifiedActivityView: draft.unifiedActivityView,
  };
}

function useInvalidFields(setDraft: Dispatch<SetStateAction<AppSettings>>) {
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<string>>(() => new Set());

  function handleValidityChange(id: string, valid: boolean) {
    if (!valid) {
      // Invalid raw text never reaches onChange, so it never dirties the
      // draft — a background reseed would clobber it. Dirty-mark here, same
      // as useReopenWindowState's setDraft((c) => c).
      setDraft((current) => current);
    }
    setInvalidFields((previous) => {
      const next = new Set(previous);
      if (valid) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return { hasInvalidField: invalidFields.size > 0, handleValidityChange };
}

interface SaveAcknowledgement {
  readonly sequence: number;
  readonly reopenWindowHours: number;
}

function usePolicySave(draft: AppSettings, markClean: () => void) {
  const t = useTranslations("adminPeriod");
  const updateSettingsMut = useUpdateSettingsMut(t("settings.toastLabel"));
  const [showSaved, setShowSaved] = useState(false);
  const [saveAcknowledgement, setSaveAcknowledgement] = useState<SaveAcknowledgement | null>(null);

  function handleSave() {
    const submitted = toPeriodPolicyPatch(draft);
    updateSettingsMut.mutate(submitted, {
      onSuccess: () => {
        markClean();
        setSaveAcknowledgement((current) => ({
          sequence: (current?.sequence ?? 0) + 1,
          reopenWindowHours: submitted.reopenWindowHours,
        }));
        setShowSaved(true);
      },
    });
  }

  return {
    handleSave,
    isSaving: updateSettingsMut.isPending,
    isSaved: showSaved,
    setShowSaved,
    saveAcknowledgement,
  };
}

function usePeriodPolicyForm(serverSettings: AppSettings) {
  const { draft, setDraft, markClean, isDirty } = useServerSeededDraft<AppSettings>(serverSettings);
  const { setShowSaved, ...save } = usePolicySave(draft, markClean);
  const [pendingRawInput, setPendingRawInput] = useState(false);
  const validity = useInvalidFields(setDraft);

  const updateDraft: Dispatch<SetStateAction<AppSettings>> = (next) => {
    setShowSaved(false);
    setDraft(next);
  };

  // The shared draft hook installs only accepted clean server values by reference.
  const acceptedServerSeed = draft === serverSettings ? serverSettings : null;
  const draftPatch = toPeriodPolicyPatch(draft);
  const serverPatch = toPeriodPolicyPatch(serverSettings);
  const hasChanges =
    isDirty && (JSON.stringify(draftPatch) !== JSON.stringify(serverPatch) || pendingRawInput);

  return {
    acceptedServerSeed,
    hasChanges,
    draft,
    ...validity,
    ...save,
    setPendingRawInput,
    updateDraft,
  };
}

function InvalidHint() {
  const t = useTranslations("adminPeriod");
  return (
    <p
      className="text-compact text-[var(--color-destructive)]"
      data-testid="period-policy-invalid-hint"
    >
      {t("settings.fixInvalidHint")}
    </p>
  );
}

interface PeriodPolicyFieldsForm {
  readonly draft: AppSettings;
  readonly updateDraft: Dispatch<SetStateAction<AppSettings>>;
  readonly handleValidityChange: (id: string, valid: boolean) => void;
  readonly acceptedServerSeed: AppSettings | null;
  readonly saveAcknowledgement: SaveAcknowledgement | null;
  readonly setPendingRawInput: (pending: boolean) => void;
}

interface PeriodPolicyFieldsProps {
  readonly form: PeriodPolicyFieldsForm;
  readonly timeZone: string;
}

function PeriodPolicyFields({ form, timeZone }: PeriodPolicyFieldsProps) {
  return (
    <>
      <PeriodBaseFields
        draft={form.draft}
        setDraft={form.updateDraft}
        onValidityChange={form.handleValidityChange}
      />
      <PeriodCycleFields
        timeZone={timeZone}
        acceptedServerSeed={form.acceptedServerSeed}
        draft={form.draft}
        saveAcknowledgement={form.saveAcknowledgement}
        setDraft={form.updateDraft}
        onValidityChange={form.handleValidityChange}
        onPendingRawChange={form.setPendingRawInput}
      />
      <UnifiedActivityViewToggle
        checked={form.draft.unifiedActivityView}
        onCheckedChange={(checked) =>
          form.updateDraft((current) => ({
            ...current,
            unifiedActivityView: checked,
          }))
        }
      />
    </>
  );
}

export function PeriodsSubTab({
  serverSettings,
  onDirtyChange,
}: {
  readonly serverSettings: AppSettings;
  readonly onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const form = usePeriodPolicyForm(serverSettings);
  const { hasChanges, hasInvalidField, isSaving, isSaved } = form;
  // Text that does not parse never reaches the draft, yet leaving would lose it.
  useReportDirty(hasChanges || hasInvalidField, onDirtyChange);

  return (
    <fieldset disabled={isSaving} className="min-w-0 max-w-lg space-y-5">
      <PeriodPolicyFields form={form} timeZone={serverSettings.defaultTimezone} />

      {hasInvalidField && <InvalidHint />}

      <SavePeriodPolicyRow
        isSaving={isSaving}
        isSaved={isSaved}
        disabled={hasInvalidField || !hasChanges}
        showNoChanges={!hasChanges && !hasInvalidField && !isSaving && !isSaved}
        onSave={form.handleSave}
      />
    </fieldset>
  );
}
