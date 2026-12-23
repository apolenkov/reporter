"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import { TabHeader, TabPrimaryButton, TabSearch } from "../../../../shared/ui/tabs/tab-header";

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
        <TabPrimaryButton
          label={t("reminders.newButton")}
          ariaLabel={t("reminders.newButton")}
          icon={<PlusIcon />}
          onClick={onNewReminder}
          disabled={newReminderDisabled}
          testId="new-policy-button"
        />
      }
    />
  );
}
