"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { SlideSkeleton } from "../../../../../../slides";

function SlidesHeaderSkeleton() {
  return (
    <header
      data-testid="lead-skeleton-header"
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
      className="lead-week-header flex min-w-0 flex-col gap-2 pb-2"
    >
      <div className="flex min-h-[var(--touch-target-min)] min-w-0 items-center justify-between gap-x-3">
        <div className="flex min-w-0 items-center gap-x-2">
          <Skeleton className="h-7 w-60 max-w-full" />
          <Skeleton className="h-[var(--touch-target-min)] w-24" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="size-[var(--touch-target-min)] rounded-[var(--radius)]" />
          <Skeleton className="h-10 w-28 rounded-[var(--radius-md)]" />
        </div>
      </div>
      <Skeleton className="h-5 w-72 max-w-full" />
    </header>
  );
}

export function SlidesLoadingSkeleton({ label }: { readonly label: string }): JSX.Element {
  return (
    <div
      role="status"
      className="space-y-5"
      aria-busy="true"
      aria-label={label}
      data-testid="lead-form-skeleton"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <SlidesHeaderSkeleton />
      <SlideSkeleton announce={false} toolbar="lead" />
    </div>
  );
}
