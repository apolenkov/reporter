"use client";

import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { PolicyFormState } from "../../model/admin-types/reminders-form-state";
import {
  getOffsetAmount,
  getOffsetUnit,
  OFFSET_UNITS,
  type OffsetUnit,
  offsetUnitFactor,
} from "../../model/admin-types/reminders-tab-format";
import { POLICY_FORM_LABEL_CLASS } from "./policy-form-styles";

// Strict parse: blank, negative, or non-numeric text yields null so the caller
// keeps the raw draft text and surfaces a validation error instead of silently
// storing a 0 offset (no-fallback policy).
function parseOffsetMagnitude(raw: string): number | null {
  const text = raw.trim();
  if (text === "") return null;
  const parsed = Number(text);
  // The wire schema requires whole minutes; decimals fail int() on save.
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
}

// Stored offset is signed minutes; "before deadline" is the negative side.
function signedOffsetMinutes(magnitude: number, unit: OffsetUnit, beforeDeadline: boolean): number {
  const minutes = magnitude * offsetUnitFactor(unit);
  return beforeDeadline ? -minutes : minutes;
}

// The three controls edit one signed offset together, so each receives the
// whole decoded offset plus the single writer that re-encodes it.
interface OffsetControlProps {
  readonly magnitude: number;
  readonly unit: OffsetUnit;
  readonly beforeDeadline: boolean;
  readonly applyOffset: (amount: number, unit: OffsetUnit, beforeDeadline: boolean) => void;
  readonly onValidityChange?: ((valid: boolean) => void) | undefined;
}

// Render-phase adjust: reseed raw text when the committed magnitude changes
// externally (e.g. unit switch) without an effect.
function useRawMagnitude(magnitude: number) {
  const [raw, setRaw] = useState(() => String(magnitude));
  const [error, setError] = useState<string | null>(null);
  const [committedValue, setCommittedValue] = useState(magnitude);
  if (committedValue !== magnitude) {
    setCommittedValue(magnitude);
    if (error === null) setRaw(String(magnitude));
  }
  return { raw, setRaw, error, setError };
}

function useOffsetDraft({
  magnitude,
  unit,
  beforeDeadline,
  applyOffset,
  onValidityChange,
}: OffsetControlProps) {
  const t = useTranslations("adminOps");
  const { raw, setRaw, error, setError } = useRawMagnitude(magnitude);

  function handleChange(text: string) {
    setRaw(text);
    const parsed = parseOffsetMagnitude(text);
    if (parsed === null) {
      setError(t("reminders.form.offsetError"));
      onValidityChange?.(false);
      return;
    }
    setError(null);
    onValidityChange?.(true);
    applyOffset(parsed, unit, beforeDeadline);
  }
  return { raw, error, handleChange };
}

function OffsetError({ error }: { readonly error: string | null }) {
  if (error === null) return null;
  return (
    <p
      id="policy-offset-minutes-error"
      className="text-compact text-[var(--color-destructive)]"
      role="alert"
    >
      {error}
    </p>
  );
}

// Keeps the raw draft text and commits only a parsed non-negative magnitude;
// invalid input surfaces an inline error instead of silently becoming 0.
function OffsetAmountInput(props: OffsetControlProps) {
  const t = useTranslations("adminOps");
  const { raw, error, handleChange } = useOffsetDraft(props);

  return (
    <div>
      <Input
        id="policy-offset-minutes"
        name="reminder-offset-amount"
        type="number"
        autoComplete="off"
        min={0}
        aria-invalid={error !== null}
        aria-describedby={error ? "policy-offset-minutes-error" : undefined}
        value={raw}
        onChange={(e) => {
          handleChange(e.target.value);
        }}
        aria-label={t("reminders.form.offsetAmountAria")}
      />
      <OffsetError error={error} />
    </div>
  );
}

function OffsetUnitSelect({ magnitude, unit, beforeDeadline, applyOffset }: OffsetControlProps) {
  const t = useTranslations("adminOps");
  return (
    <Select
      name="reminder-offset-unit"
      autoComplete="off"
      aria-label={t("reminders.form.offsetUnitAria")}
      value={unit}
      onChange={(e) => {
        // The option list and the union stay in lockstep via OFFSET_UNITS;
        // a value outside it is rejected rather than asserted.
        const nextUnit = (OFFSET_UNITS as readonly string[]).includes(e.target.value)
          ? (e.target.value as OffsetUnit)
          : unit;
        applyOffset(magnitude, nextUnit, beforeDeadline);
      }}
    >
      {OFFSET_UNITS.map((option) => (
        <option key={option} value={option}>
          {t(`reminders.form.units.${option}`)}
        </option>
      ))}
    </Select>
  );
}

function OffsetDirectionSelect({
  magnitude,
  unit,
  beforeDeadline,
  applyOffset,
}: OffsetControlProps) {
  const t = useTranslations("adminOps");
  return (
    <Select
      name="reminder-offset-direction"
      autoComplete="off"
      aria-label={t("reminders.form.offsetDirectionAria")}
      value={beforeDeadline ? "before" : "after"}
      onChange={(e) => {
        applyOffset(magnitude, unit, e.target.value === "before");
      }}
    >
      <option value="before">{t("reminders.form.beforeDeadline")}</option>
      <option value="after">{t("reminders.form.afterDeadline")}</option>
    </Select>
  );
}

interface ReminderOffsetRowProps {
  readonly form: PolicyFormState;
  readonly onChange: (next: PolicyFormState | ((prev: PolicyFormState) => PolicyFormState)) => void;
  readonly onValidityChange?: (valid: boolean) => void;
}

// Offset shown to admins as a positive number + before/after toggle.
function offsetControls({ form, onChange, onValidityChange }: ReminderOffsetRowProps) {
  const unit = getOffsetUnit(form.offsetMinutes);
  const applyOffset = (amount: number, toUnit: OffsetUnit, before: boolean) => {
    onChange((prev) => ({
      ...prev,
      offsetMinutes: signedOffsetMinutes(amount, toUnit, before),
    }));
  };
  return {
    magnitude: getOffsetAmount(form.offsetMinutes, unit),
    unit,
    beforeDeadline: form.offsetMinutes <= 0,
    applyOffset,
    onValidityChange,
  };
}

export function ReminderOffsetRow(props: ReminderOffsetRowProps): JSX.Element {
  const t = useTranslations("adminOps");
  const controls = offsetControls(props);

  return (
    <div className="min-w-0 md:col-span-2">
      <label htmlFor="policy-offset-minutes" className={POLICY_FORM_LABEL_CLASS}>
        {t("reminders.form.sendLabel")}
      </label>
      <div className="grid gap-2 sm:grid-cols-[5.5rem_minmax(7.5rem,1fr)_minmax(10.5rem,1.2fr)]">
        <OffsetAmountInput {...controls} />
        <OffsetUnitSelect {...controls} />
        <OffsetDirectionSelect {...controls} />
      </div>
    </div>
  );
}
