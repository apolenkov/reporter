"use client";

import {
  type AppSettings,
  appSettingsUpdateSchema,
  organizationZoneLabel,
} from "@weeklyreport/shared";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { Dispatch, SetStateAction } from "react";
import { type JSX, useEffect, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";

// Same 0..168 (one week) bound used for grace-period hours.
const REOPEN_WINDOW_HOURS_MIN = 0;
const REOPEN_WINDOW_HOURS_MAX = 168;
const REOPEN_WINDOW_FIELD_ID = "reopen-window-hours";

interface DraftFieldProps {
  readonly draft: AppSettings;
  readonly setDraft: Dispatch<SetStateAction<AppSettings>>;
  readonly onValidityChange?: (id: string, valid: boolean) => void;
}

interface AcceptedServerSeedProps {
  readonly acceptedServerSeed: AppSettings | null;
  readonly saveAcknowledgement: {
    readonly sequence: number;
    readonly reopenWindowHours: number;
  } | null;
}

interface PendingRawChangeProps {
  readonly onPendingRawChange?: (pending: boolean) => void;
}

function parseReopenWindow(text: string): number | null {
  const parsed = /^\d+$/.test(text.trim()) ? Number.parseInt(text.trim(), 10) : null;
  return parsed !== null && parsed >= REOPEN_WINDOW_HOURS_MIN && parsed <= REOPEN_WINDOW_HOURS_MAX
    ? parsed
    : null;
}

function useReopenWindowState({
  draft,
  setDraft,
  onValidityChange,
  acceptedServerSeed,
  saveAcknowledgement,
}: DraftFieldProps & AcceptedServerSeedProps) {
  const t = useTranslations("adminPeriod");
  const [raw, setRaw] = useState(() => String(draft.reopenWindowHours));
  const [error, setError] = useState<string | null>(null);
  const [committedValue, setCommittedValue] = useState(draft.reopenWindowHours);
  const acceptedServerSeedRef = useRef(acceptedServerSeed);
  const saveAcknowledgementRef = useRef(saveAcknowledgement);

  useEffect(() => {
    if (acceptedServerSeed === null || acceptedServerSeedRef.current === acceptedServerSeed) {
      return;
    }
    acceptedServerSeedRef.current = acceptedServerSeed;
    setCommittedValue(acceptedServerSeed.reopenWindowHours);
    setRaw(String(acceptedServerSeed.reopenWindowHours));
    setError(null);
  }, [acceptedServerSeed]);

  useEffect(() => {
    if (saveAcknowledgement === null || saveAcknowledgementRef.current === saveAcknowledgement) {
      return;
    }
    saveAcknowledgementRef.current = saveAcknowledgement;
    setCommittedValue(saveAcknowledgement.reopenWindowHours);
    setRaw(String(saveAcknowledgement.reopenWindowHours));
    setError(null);
  }, [saveAcknowledgement]);

  if (committedValue !== draft.reopenWindowHours) {
    setCommittedValue(draft.reopenWindowHours);
    setRaw(String(draft.reopenWindowHours));
    setError(null);
  }

  function handleChange(text: string) {
    setRaw(text);
    const parsed = parseReopenWindow(text);
    if (parsed === null) {
      // Invalid raw text is still an unsaved edit; keep server reseeds suspended.
      setDraft((current) => current);
      setError(
        t("settings.wholeNumberError", {
          min: REOPEN_WINDOW_HOURS_MIN,
          max: REOPEN_WINDOW_HOURS_MAX,
        }),
      );
      onValidityChange?.(REOPEN_WINDOW_FIELD_ID, false);
      return;
    }
    setError(null);
    onValidityChange?.(REOPEN_WINDOW_FIELD_ID, true);
    setDraft((current) => ({ ...current, reopenWindowHours: parsed }));
  }

  return { raw, error, handleChange };
}

// The saved organization zone, which the entered clock time is read in.
interface OrganizationZoneProps {
  readonly timeZone: string;
}

function DeadlineTimeField({
  draft,
  setDraft,
  onValidityChange,
  timeZone,
}: DraftFieldProps & OrganizationZoneProps) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  const [raw, setRaw] = useState(draft.deadlineTime);
  const [committedValue, setCommittedValue] = useState(draft.deadlineTime);
  const [error, setError] = useState<string | null>(null);
  if (committedValue !== draft.deadlineTime) {
    setCommittedValue(draft.deadlineTime);
    setRaw(draft.deadlineTime);
    setError(null);
  }
  function handleChange(value: string) {
    setRaw(value);
    const valid = appSettingsUpdateSchema.safeParse({
      deadlineTime: value,
    }).success;
    onValidityChange?.("deadline-time", valid);
    if (!valid) {
      setDraft((current) => current);
      setError(t("settings.deadlineTimeInvalid"));
      return;
    }
    setError(null);
    setDraft((current) => ({ ...current, deadlineTime: value }));
  }
  return (
    <Field
      id="deadline-time"
      label={t("settings.deadlineTimeLabel", {
        zone: organizationZoneLabel(timeZone, new Date(), locale),
      })}
      hint={t("settings.deadlineTimeHint", { timeZone })}
      error={error}
    >
      <Input
        id="deadline-time"
        name="deadline-time"
        type="time"
        className="w-40"
        autoComplete="off"
        step={60}
        value={raw}
        onChange={(e) => handleChange(e.target.value)}
        aria-invalid={error !== null}
      />
    </Field>
  );
}

function AllowReopenField({
  draft,
  setDraft,
  onValidityChange,
  reopenWindowValid,
}: DraftFieldProps & { readonly reopenWindowValid: boolean }) {
  const t = useTranslations("adminPeriod");
  return (
    <label className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-sm text-[var(--color-foreground)]">
      <input
        name="allow-reopen-after-publish"
        type="checkbox"
        checked={draft.allowReopenAfterPublish}
        onChange={(e) => {
          const enabled = e.target.checked;
          onValidityChange?.(REOPEN_WINDOW_FIELD_ID, enabled ? reopenWindowValid : true);
          setDraft((current) => ({
            ...current,
            allowReopenAfterPublish: enabled,
          }));
        }}
        className="mt-1 h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-brand-accent)]"
      />
      <span>
        <span className="block font-medium">{t("settings.allowReopenTitle")}</span>
        <span className="block text-xs text-[var(--color-muted-foreground)]">
          {t("settings.allowReopenDescription")}
        </span>
      </span>
    </label>
  );
}

// Keeps the raw draft text and commits only a parsed in-bounds integer; invalid
// input surfaces an inline error instead of silently becoming 0 (no-fallback).
function ReopenWindowField({
  draft,
  state,
}: {
  readonly draft: AppSettings;
  readonly state: ReturnType<typeof useReopenWindowState>;
}) {
  const t = useTranslations("adminPeriod");
  const { raw, error, handleChange } = state;
  const showError = draft.allowReopenAfterPublish && error !== null;
  return (
    <div>
      <Field
        id={REOPEN_WINDOW_FIELD_ID}
        label={t("settings.reopenWindowLabel")}
        hint={t("settings.reopenWindowHint")}
        error={showError ? error : undefined}
      >
        <Input
          id={REOPEN_WINDOW_FIELD_ID}
          name={REOPEN_WINDOW_FIELD_ID}
          type="text"
          className="w-40"
          inputMode="numeric"
          disabled={!draft.allowReopenAfterPublish}
          aria-invalid={showError}
          value={raw}
          onChange={(e) => handleChange(e.target.value)}
        />
      </Field>
    </div>
  );
}

// Live consumers: deadlineTime (manual and scheduled period creation),
// allowReopenAfterPublish + reopenWindowHours (period.service reopen gate).
export function PeriodCycleFields({
  draft,
  setDraft,
  onValidityChange,
  acceptedServerSeed,
  saveAcknowledgement,
  onPendingRawChange,
  timeZone,
}: DraftFieldProps &
  AcceptedServerSeedProps &
  PendingRawChangeProps &
  OrganizationZoneProps): JSX.Element {
  const reopenWindowState = useReopenWindowState({
    draft,
    setDraft,
    acceptedServerSeed,
    saveAcknowledgement,
    ...(onValidityChange === undefined ? {} : { onValidityChange }),
  });
  const { raw } = reopenWindowState;
  // "072" is still 72; only text that means another value waits to be saved.
  const pendingRawChange = raw.trim() === "" || Number(raw) !== draft.reopenWindowHours;
  useEffect(() => {
    onPendingRawChange?.(pendingRawChange);
  }, [onPendingRawChange, pendingRawChange]);

  return (
    <>
      <DeadlineTimeField
        timeZone={timeZone}
        draft={draft}
        setDraft={setDraft}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
      <AllowReopenField
        draft={draft}
        setDraft={setDraft}
        reopenWindowValid={reopenWindowState.error === null}
        {...(onValidityChange === undefined ? {} : { onValidityChange })}
      />
      <ReopenWindowField draft={draft} state={reopenWindowState} />
    </>
  );
}
