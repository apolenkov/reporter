"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type {
  AdminReminderPolicyView,
  AdminReminderView,
} from "../../model/admin-types/admin-types";
import {
  describeRecipient,
  formatPolicyTiming,
  nextSendDate,
} from "../../model/admin-types/reminders-tab-format";

interface PolicyRowProps {
  readonly policy: AdminReminderPolicyView;
  // Derived rules feed only the next-send line.
  readonly derivedRules: readonly AdminReminderView[];
  readonly isBusy: boolean;
  // Injected so the next-send line is deterministic in tests.
  readonly now: Date;
  readonly timeZone: string;
  readonly onToggleActive: () => void;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
}

const ACTION_BASE =
  "btn-press inline-flex min-h-[34px] items-center rounded-[var(--radius-pill)] border bg-[var(--color-card)] px-3 text-compact font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const EDIT_ACTION_CLASS = `${ACTION_BASE} border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-empty)]`;

const REMOVE_ACTION_CLASS = `${ACTION_BASE} border-[color-mix(in_srgb,var(--color-destructive)_30%,transparent)] text-[var(--color-destructive)] hover:bg-[var(--color-status-blocked-bg)]`;

function PolicyToggle({
  policy,
  timing,
  isBusy,
  onToggleActive,
}: {
  readonly policy: AdminReminderPolicyView;
  readonly timing: string;
  readonly isBusy: boolean;
  readonly onToggleActive: () => void;
}) {
  const t = useTranslations("adminOps");
  return (
    <button
      type="button"
      role="switch"
      aria-checked={policy.active}
      // Stable per-reminder name — on/off state is carried by aria-checked,
      // and the timing phrase disambiguates this row from the others.
      aria-label={t("reminders.row.toggleAria", { timing })}
      data-testid={`toggle-${policy.id}`}
      disabled={isBusy}
      onClick={onToggleActive}
      // The pseudo-element extends the 36x20 track to a 44px target.
      className={`btn-press relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 p-0.5 transition-colors before:absolute before:-inset-x-1.5 before:-inset-y-3.5 disabled:cursor-not-allowed disabled:opacity-50 ${
        policy.active
          ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)]"
          : "border-[var(--color-input)] bg-[var(--color-card)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-3 rounded-full transition-transform motion-reduce:transition-none ${
          policy.active
            ? "translate-x-4 bg-[var(--color-card)]"
            : "translate-x-0 bg-[var(--color-input)]"
        }`}
      />
    </button>
  );
}

function PolicySummary({
  policy,
  timing,
  headingId,
  nextSendLine,
}: {
  readonly policy: AdminReminderPolicyView;
  readonly timing: string;
  readonly headingId: string;
  readonly nextSendLine: string;
}) {
  const locale = useAppLocale();
  return (
    <div className="min-w-0">
      <h3
        id={headingId}
        className="text-base font-semibold leading-6 text-[var(--color-foreground)]"
      >
        {timing}
      </h3>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {describeRecipient(policy.audience, locale)}
      </p>
      <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">{nextSendLine}</p>
    </div>
  );
}

function PolicyActions({
  policyId,
  timing,
  isBusy,
  onEdit,
  onRemove,
}: {
  readonly policyId: string;
  readonly timing: string;
  readonly isBusy: boolean;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
}) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
      <button
        type="button"
        onClick={onEdit}
        disabled={isBusy}
        aria-label={t("reminders.row.editAria", { timing })}
        data-testid={`edit-${policyId}`}
        className={EDIT_ACTION_CLASS}
      >
        {common("actions.edit")}
      </button>
      <button
        type="button"
        onClick={onRemove}
        disabled={isBusy}
        aria-label={t("reminders.row.removeAria", { timing })}
        data-testid={`remove-${policyId}`}
        className={REMOVE_ACTION_CLASS}
      >
        {common("actions.remove")}
      </button>
    </div>
  );
}

export function PolicyRow({
  policy,
  derivedRules,
  isBusy,
  now,
  timeZone,
  onToggleActive,
  onEdit,
  onRemove,
}: PolicyRowProps): JSX.Element {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const timing = formatPolicyTiming(policy, locale);
  const next = policy.active ? nextSendDate(derivedRules, now, timeZone, locale) : null;
  const nextSendLine = next
    ? t("reminders.row.nextSend", { date: next })
    : t("reminders.row.noUpcoming");

  return (
    <div
      data-testid={`policy-row-${policy.id}`}
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card-compact)]"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <PolicyToggle
            policy={policy}
            timing={timing}
            isBusy={isBusy}
            onToggleActive={onToggleActive}
          />
          <PolicySummary
            policy={policy}
            timing={timing}
            headingId={`reminder-${policy.id}-heading`}
            nextSendLine={nextSendLine}
          />
        </div>

        <PolicyActions
          policyId={policy.id}
          timing={timing}
          isBusy={isBusy}
          onEdit={onEdit}
          onRemove={onRemove}
        />
      </div>
    </div>
  );
}
