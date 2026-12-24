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
      className="lead-week-header flex min-w-0 flex-col gap-0.5 pb-2 md:pt-2"
    >
      <div className="flex min-h-[var(--touch-target-min)] min-w-0 items-center justify-between gap-x-3">
        <div className="flex min-w-0 items-center gap-x-1 md:gap-x-2">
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

function SlidesTabsSkeleton() {
  return (
    <div
      data-testid="lead-skeleton-slides-tabs"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      <div className="flex gap-6">
        <Skeleton className="h-[var(--touch-target-min)] w-20" />
        <Skeleton className="h-[var(--touch-target-min)] w-12" />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <div className="flex gap-6">
          <Skeleton className="h-[var(--touch-target-min)] w-14" />
          <Skeleton className="h-[var(--touch-target-min)] w-14" />
        </div>
        <Skeleton className="h-[var(--touch-target-min)] w-44" />
      </div>
    </div>
  );
}

/** The slides page before it loads: quiet header, tabs line, strip and slide. */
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
      <SlidesTabsSkeleton />
      <SlideSkeleton announce={false} toolbar="none" />
    </div>
  );
}
