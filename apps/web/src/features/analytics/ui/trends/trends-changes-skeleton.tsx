"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

// Occupies the changes block slot above the tables while history loads, so
// the tables below do not jump down when the block arrives on a phone.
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
      <div className="space-y-2">
        <Skeleton className="h-5 w-40 max-w-full" />
        <div className="space-y-1 pl-5">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-5/6" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      </div>
    </section>
  );
}
