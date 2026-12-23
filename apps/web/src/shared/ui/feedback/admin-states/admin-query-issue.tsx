"use client";

import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface AdminQueryIssueProps {
  readonly description: string;
  readonly onRetry?: (() => void) | undefined;
}

export function AdminQueryIssue({ description, onRetry }: AdminQueryIssueProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <ErrorState
      heading="h2"
      title={t("shell.queryIssueTitle")}
      description={description}
      onRetry={onRetry}
    />
  );
}
