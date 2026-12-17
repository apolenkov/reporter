"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";

export function LeadReportPreviewHeader({ reportId }: { readonly reportId: string }): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <header className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {/* R61: eyebrow banner, not a second H1 — the embedded report
            owns the page's single "Status Report" heading. */}
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-muted-foreground)]">
          {t("preview.eyebrow")}
        </p>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{t("preview.subtitle")}</p>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href={`${LEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}`}
          className="inline-flex min-h-11 items-center whitespace-nowrap rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)]"
        >
          {t("preview.backToForm")}
        </Link>
      </div>
    </header>
  );
}
