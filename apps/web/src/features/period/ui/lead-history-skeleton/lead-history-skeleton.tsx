"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface LeadHistorySkeletonProps {
  readonly count?: number;
  readonly isLead?: boolean;
}

const DEFAULT_SKELETON_CARD_COUNT = 10;

function SkeletonCard() {
  return (
    <div className="card-surface min-w-0 px-3 py-2">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="col-span-2 flex min-h-11 min-w-0 items-center md:col-span-1">
          <Skeleton className="h-5 w-3/4" />
        </div>
        <div className="col-span-2 md:col-span-1">
          <Skeleton className="h-5 w-2/3" />
        </div>
        <Skeleton className="h-5 w-2/3" />
        <div className="col-start-2 flex min-h-11 items-center md:col-start-auto">
          <Skeleton className="h-4 w-11" />
        </div>
      </div>
    </div>
  );
}

export function LeadHistorySkeleton({
  count = DEFAULT_SKELETON_CARD_COUNT,
  isLead = false,
}: LeadHistorySkeletonProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <div
      className="grid grid-cols-1 gap-2"
      role="status"
      aria-busy="true"
      aria-label={t("nav.loadingHistory")}
    >
      {isLead ? <Skeleton className="h-5 w-3/4" /> : null}
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}
