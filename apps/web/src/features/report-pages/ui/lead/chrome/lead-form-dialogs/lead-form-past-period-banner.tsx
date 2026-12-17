"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";

interface LeadFormPastPeriodBannerProps {
  readonly pinnedReportId: string | undefined;
  readonly activeReportId: string | null;
}

// Shows when the [reportId] segment is not the active report.
export function LeadFormPastPeriodBanner({
  pinnedReportId,
  activeReportId,
}: LeadFormPastPeriodBannerProps): JSX.Element | null {
  const t = useTranslations("leadHeader");
  const isPastPeriod =
    Boolean(pinnedReportId) && activeReportId !== null && pinnedReportId !== activeReportId;
  if (!isPastPeriod) return null;
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
      <span className="text-sm text-[var(--color-muted-foreground)]">
        {t("header.pastPeriodBanner")}
      </span>
    </div>
  );
}
