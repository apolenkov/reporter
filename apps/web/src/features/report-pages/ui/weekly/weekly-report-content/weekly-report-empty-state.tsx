import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";

export function ReportEmptyState({
  periodLabel,
  submissionCount,
}: {
  readonly periodLabel: string;
  readonly submissionCount: number;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <EmptyState
      data-testid="empty-report-state"
      title={t("content.emptyTitle", { periodLabel })}
      description={
        submissionCount > 0 ? t("content.emptySubmittedBody") : t("content.emptyNoneBody")
      }
      action={
        <Link
          href="/reports"
          className="text-sm font-medium text-[var(--color-primary)] underline-offset-4 hover:underline"
        >
          {t("content.viewHistoryLink")}
        </Link>
      }
    />
  );
}
