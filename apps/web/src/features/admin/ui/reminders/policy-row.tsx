"use client";

import { Switch } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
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
  readonly onRemove: (trigger?: HTMLButtonElement) => void;
}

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
    <Switch
      checked={policy.active}
      // Stable per-reminder name — the switch itself reports on or off, and the
      // timing phrase disambiguates this row from the others.
      aria-label={t("reminders.row.toggleAria", { timing })}
      data-testid={`toggle-${policy.id}`}
      disabled={isBusy}
      onCheckedChange={onToggleActive}
      className="mt-0.5"
    />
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
    <div className="min-w-0 grow basis-40 break-words">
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

interface PolicyActionsProps {
  readonly policyId: string;
  readonly timing: string;
  readonly isBusy: boolean;
  readonly onEdit: () => void;
  readonly onRemove: (trigger?: HTMLButtonElement) => void;
}

function removeItem({ policyId, isBusy, onRemove }: PolicyActionsProps, label: string) {
  return {
    key: "remove",
    label,
    destructive: true,
    disabled: isBusy,
    testId: `remove-${policyId}`,
    onSelect: (trigger?: HTMLButtonElement) => {
      onRemove(trigger);
    },
  };
}

function PolicyActions(props: PolicyActionsProps) {
  const { policyId, timing } = props;
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <RowActions
      name={timing}
      menuTestId={`policy-menu-${policyId}`}
      edit={{
        ariaLabel: t("reminders.row.editAria", { timing }),
        onClick: props.onEdit,
        disabled: props.isBusy,
        testId: `edit-${policyId}`,
      }}
      items={[removeItem(props, common("actions.delete"))]}
    />
  );
}

function usePolicyTexts({ policy, derivedRules, now, timeZone }: PolicyRowProps) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const timing = formatPolicyTiming(policy, locale);
  const canSchedule = policy.active && (policy.validUntil === null || policy.validUntil >= now);
  const next = policy.active ? nextSendDate(derivedRules, now, { timeZone, locale }) : null;
  const noDateKey =
    canSchedule && derivedRules.length === 0
      ? "reminders.row.noScheduledSend"
      : "reminders.row.noUpcoming";
  const nextSendLine = next ? t("reminders.row.nextSend", { date: next }) : t(noDateKey);
  return { timing, nextSendLine };
}

export function PolicyRow(props: PolicyRowProps): JSX.Element {
  const { policy, isBusy } = props;
  const { timing, nextSendLine } = usePolicyTexts(props);
  return (
    <div
      data-testid={`policy-row-${policy.id}`}
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card-compact)]"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2 lg:flex-1">
          <PolicyToggle {...props} timing={timing} />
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
          onEdit={props.onEdit}
          onRemove={props.onRemove}
        />
      </div>
    </div>
  );
}
