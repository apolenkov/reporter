import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

export function PeriodNavigationSkeleton({ testId }: { readonly testId: string }): JSX.Element {
  return (
    <div
      data-testid={testId}
      className="grid min-w-0 max-w-full basis-full grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-1.5 md:flex md:basis-auto"
      aria-hidden="true"
    >
      <Skeleton className="col-start-1 row-start-2 h-[var(--toolbar-control-h)] w-20 rounded-[var(--radius-pill)] md:col-auto md:row-auto xl:w-[var(--toolbar-control-h)]" />
      <Skeleton className="col-span-full row-start-1 h-[var(--toolbar-control-h)] min-w-0 flex-1 rounded-lg md:col-auto md:row-auto md:w-64 md:flex-none" />
      <Skeleton className="col-start-2 row-start-2 h-[var(--toolbar-control-h)] w-20 rounded-[var(--radius-pill)] md:col-auto md:row-auto xl:w-[var(--toolbar-control-h)]" />
    </div>
  );
}
