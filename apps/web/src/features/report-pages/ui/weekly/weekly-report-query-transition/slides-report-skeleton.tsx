"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PeriodNavigationSkeleton } from "../../../../period";
import { SlideSkeleton } from "../../../../slides";

const TOUCH = "h-[var(--touch-target-min)] rounded-[var(--radius-pill)]";
const ACTION = "h-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]";

// The boxes of the loaded header: week and arrows, menu, actions, state line.
function SlidesHeaderSkeleton({ audience }: { readonly audience: "head" | "viewer" }) {
  const t = useTranslations("headReports");
  return (
    <header
      data-testid="weekly-skeleton-header"
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <h1 className="min-w-0 font-[family-name:var(--font-sans)] text-xl font-semibold tracking-tight md:text-2xl">
        {t("shell.statusReport")}
      </h1>
      <PeriodNavigationSkeleton testId="weekly-period-navigation-skeleton" />
      <div className="ml-auto flex flex-wrap items-center gap-2 max-md:contents">
        <Skeleton className={`w-[var(--touch-target-min)] max-md:ml-auto ${TOUCH}`} />
        <div
          data-testid="weekly-skeleton-document-actions"
          className="flex gap-1.5 max-md:order-1 max-md:basis-full"
        >
          <Skeleton className={`w-[var(--toolbar-control-h)] ${ACTION}`} />
          {audience === "head" ? <Skeleton className={`w-36 ${ACTION}`} /> : null}
        </div>
      </div>
      <div className="basis-full max-md:order-2">
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
    </header>
  );
}

function SlidesTabsSkeleton() {
  return (
    <div
      data-testid="weekly-skeleton-view-tabs"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      <div className="flex gap-6">
        <Skeleton className={`w-16 ${TOUCH}`} />
        <Skeleton className={`w-12 ${TOUCH}`} />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <div className="flex gap-6">
          <Skeleton className={`w-12 ${TOUCH}`} />
          <Skeleton className={`w-14 ${TOUCH}`} />
        </div>
        <Skeleton className={`w-48 ${TOUCH}`} />
      </div>
    </div>
  );
}

/** The slides page before it loads: header, tabs line, strip and slide. */
export function SlidesReportSkeleton({
  audience,
}: {
  readonly audience: "head" | "viewer";
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <div
      role="status"
      className="head-dashboard-route space-y-4"
      aria-busy="true"
      aria-label={t("shell.loadingStatusReportAria")}
      data-testid="weekly-report-skeleton"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <SlidesHeaderSkeleton audience={audience} />
      <SlidesTabsSkeleton />
      <SlideSkeleton announce={false} toolbar="none" />
    </div>
  );
}
