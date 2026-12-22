"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

// In-app breadcrumb for a report surface. The current crumb carries the report's
// identifying period metadata, mirroring `<title>` (report-routing spec).
export function ReportBreadcrumb({
  label,
  reportsHref = "/reports",
}: {
  readonly label: string;
  readonly reportsHref?: string;
}): JSX.Element {
  const t = useTranslations("common");
  return (
    <nav aria-label={t("breadcrumb.label")} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-compact text-[var(--color-muted-foreground)]">
        <li className="shrink-0">
          <Link
            href={reportsHref}
            className="inline-flex min-h-6 items-center py-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {t("breadcrumb.reports")}
          </Link>
        </li>
        <li aria-hidden="true" className="shrink-0">
          /
        </li>
        <li aria-current="page" className="truncate font-medium text-[var(--color-foreground)]">
          {label}
        </li>
      </ol>
    </nav>
  );
}
