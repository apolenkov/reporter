import type { JSX } from "react";

import type { PolicyFormState } from "../../model/admin-types/reminders-form-state";
import { timezoneOptionsWith } from "../../model/timezone-options/timezone-options";
import { POLICY_FORM_INPUT_CLASS, POLICY_FORM_LABEL_CLASS } from "./policy-form-styles";

interface PolicyFieldProps {
  readonly form: PolicyFormState;
  readonly onChange: (next: PolicyFormState | ((prev: PolicyFormState) => PolicyFormState)) => void;
}

function TimezoneField({ form, onChange }: PolicyFieldProps) {
  return (
    <div className="md:col-span-2">
      <label htmlFor="policy-timezone" className={POLICY_FORM_LABEL_CLASS}>
        Timezone
      </label>
      <select
        id="policy-timezone"
        name="reminder-timezone"
        autoComplete="off"
        value={form.timezone}
        onChange={(e) => onChange((prev) => ({ ...prev, timezone: e.target.value }))}
        className={POLICY_FORM_INPUT_CLASS}
      >
        {timezoneOptionsWith(form.timezone).map((group) => (
          <optgroup key={group.group} label={group.group}>
            {group.zones.map((zone) => (
              <option key={zone.value} value={zone.value}>
                {zone.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

function ValidFromField({ form, onChange }: PolicyFieldProps) {
  return (
    <div>
      <label htmlFor="policy-valid-from" className={POLICY_FORM_LABEL_CLASS}>
        Valid from
      </label>
      <input
        id="policy-valid-from"
        name="reminder-valid-from"
        type="date"
        autoComplete="off"
        value={form.validFromIso}
        onChange={(e) => onChange((prev) => ({ ...prev, validFromIso: e.target.value }))}
        className={POLICY_FORM_INPUT_CLASS}
      />
    </div>
  );
}

// Unchecking "forever" must NOT silently substitute today's date — the end
// date stays deliberately empty until the admin picks one, and the form's
// validity gate (Save disabled + hint) enforces that a real date is chosen.
function ForeverToggle({ form, onChange }: PolicyFieldProps) {
  return (
    <label className="inline-flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]">
      <input
        type="checkbox"
        name="reminder-no-end-date"
        autoComplete="off"
        checked={form.foreverChecked}
        onChange={(e) =>
          onChange((prev) => ({
            ...prev,
            foreverChecked: e.target.checked,
            validUntilIso: e.target.checked ? null : "",
          }))
        }
        aria-label="forever (no end date)"
      />
      <span>forever</span>
    </label>
  );
}

function ValidUntilField({ form, onChange }: PolicyFieldProps) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label
          htmlFor="policy-valid-until"
          className="text-xs font-semibold text-[var(--color-muted-foreground)]"
        >
          Valid until
        </label>
        <ForeverToggle form={form} onChange={onChange} />
      </div>
      <input
        id="policy-valid-until"
        name="reminder-valid-until"
        type="date"
        autoComplete="off"
        value={form.validUntilIso ?? ""}
        disabled={form.foreverChecked}
        onChange={(e) =>
          onChange((prev) => ({
            ...prev,
            validUntilIso: e.target.value,
          }))
        }
        className={`${POLICY_FORM_INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-[var(--color-muted)] disabled:opacity-50`}
      />
    </div>
  );
}

export function PolicyFormAdvancedFields({ form, onChange }: PolicyFieldProps): JSX.Element {
  return (
    <details
      data-testid="reminder-advanced"
      className="mt-4 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)]"
    >
      <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-[var(--color-muted-foreground)]">
        Advanced
      </summary>
      <div className="grid gap-4 border-t border-[var(--color-border)] p-3 md:grid-cols-2">
        <TimezoneField form={form} onChange={onChange} />
        <ValidFromField form={form} onChange={onChange} />
        <ValidUntilField form={form} onChange={onChange} />
      </div>
    </details>
  );
}
