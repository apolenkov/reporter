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
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] py-16 text-center"
      data-testid="empty-report-state"
    >
      <p className="text-base font-semibold text-[var(--color-foreground)]">
        {t("content.emptyTitle", { periodLabel })}
      </p>
      <p className="mt-1.5 text-sm text-[var(--color-muted-foreground)]">
        {submissionCount > 0 ? t("content.emptySubmittedBody") : t("content.emptyNoneBody")}
      </p>
      <Link
        href="/reports"
        className="mt-4 text-sm font-medium text-[var(--color-primary)] underline-offset-4 hover:underline"
      >
        {t("content.viewHistoryLink")}
      </Link>
    </div>
  );
}
