"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import { TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";

interface RemindersTabHeaderProps {
  readonly policyCount: number;
  readonly search: string;
  readonly onSearchChange: (next: string) => void;
  readonly onNewReminder: () => void;
  readonly newReminderDisabled: boolean;
}

export function RemindersTabHeader({
  policyCount,
  search,
  onSearchChange,
  onNewReminder,
  newReminderDisabled,
}: RemindersTabHeaderProps): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <TabHeader
      title={t("reminders.title")}
      description={t("reminders.description")}
      count={t("reminders.count", { count: policyCount })}
      search={
        <TabSearch
          value={search}
          onChange={onSearchChange}
          placeholder={t("reminders.searchPlaceholder")}
          testId="reminders-search"
          ariaLabel={t("reminders.searchAria")}
        />
      }
      actions={
        <button
          type="button"
          onClick={onNewReminder}
          disabled={newReminderDisabled}
          data-testid="new-policy-button"
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <PlusIcon />
          {t("reminders.newButton")}
        </button>
      }
    />
  );
}
