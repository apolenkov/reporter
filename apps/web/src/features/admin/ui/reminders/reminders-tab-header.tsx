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

function NewReminderButton({
  onClick,
  disabled,
}: {
  readonly onClick: () => void;
  readonly disabled: boolean;
}) {
  const t = useTranslations("adminOps");
  return (
    <TabPrimaryButton
      label={t("reminders.newButton")}
      ariaLabel={t("reminders.newButton")}
      icon={<PlusIcon />}
      onClick={onClick}
      disabled={disabled}
      testId="new-policy-button"
    />
  );
}

export function RemindersTabHeader(props: RemindersTabHeaderProps): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <TabHeader
      title={t("reminders.title")}
      description={t("reminders.description")}
      count={t("reminders.count", { count: props.policyCount })}
      search={
        <TabSearch
          value={props.search}
          onChange={props.onSearchChange}
          placeholder={t("reminders.searchPlaceholder")}
          testId="reminders-search"
          ariaLabel={t("reminders.searchAria")}
        />
      }
      actions={
        <NewReminderButton onClick={props.onNewReminder} disabled={props.newReminderDisabled} />
      }
    />
  );
}
