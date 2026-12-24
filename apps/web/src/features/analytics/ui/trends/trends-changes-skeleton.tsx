"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

// Occupies the changes block slot above the tables while history loads. The
// loaded block names the compared weeks and one summary line, so the placeholder
// reserves the same three lines and no data-dependent list rows.
export function TrendsChangesSkeleton(): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <section
      role="status"
      aria-busy="true"
      aria-label={t("trends.loadingChangesAria")}
      data-testid="trends-changes-skeleton"
      className="card-surface min-w-0 p-4 sm:p-6"
    >
      <Skeleton className="mb-3 h-7 w-64 max-w-full" />
      <Skeleton className="mb-3 h-5 w-44 max-w-full" />
      <Skeleton className="h-5 w-56 max-w-full" />
    </section>
  );
}
