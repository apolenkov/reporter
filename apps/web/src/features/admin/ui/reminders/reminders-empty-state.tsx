"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Bell } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";

interface RemindersEmptyStateProps {
  readonly hasNoPolicies: boolean;
  readonly onCreate: () => void;
}

export function RemindersEmptyState({
  hasNoPolicies,
  onCreate,
}: RemindersEmptyStateProps): JSX.Element {
  const t = useTranslations("adminOps");
  if (!hasNoPolicies) {
    return <EmptyState data-testid="reminders-empty-state" title={t("reminders.empty.noMatch")} />;
  }
  return (
    <EmptyState
      data-testid="reminders-empty-state"
      icon={<Bell className="size-5" />}
      title={t("reminders.empty.title")}
      description={t("reminders.empty.description")}
      action={
        <Button type="button" onClick={onCreate}>
          <PlusIcon />
          {t("reminders.empty.createFirst")}
        </Button>
      }
    />
  );
}
