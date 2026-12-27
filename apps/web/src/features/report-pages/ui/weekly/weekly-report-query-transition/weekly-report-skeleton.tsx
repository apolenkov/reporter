"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { SlideSkeleton } from "../../../../slides";
import { REPORT_ROW_GRID } from "../../product/accordion-header";
import { REPORT_CARD_CLASS } from "../../report-page/product-list-card";
import {
  ReportPageHeaderSkeleton,
  type ReportSkeletonAudience,
  ReportTabsSkeleton,
  SlidesTabsSkeleton,
} from "./report-page-shell-skeleton";

// The loaded product list shows every product of the report; fifteen rows are
// the bounded overview and no data-dependent directions or sections are drawn.
const PRODUCT_ROW_COUNT = 15;
const PRODUCT_ROW_KEYS = Array.from(
  { length: PRODUCT_ROW_COUNT },
  (_, index) => `product-skeleton-${String(index)}`,
);

function ProductRowSkeleton(): JSX.Element {
  return (
    <div className="border-t border-[var(--color-border-subtle)]">
      <div
        className={`${REPORT_ROW_GRID} py-2.5 max-md:min-h-[var(--touch-target-min)]`}
        aria-hidden="true"
      >
        <span className="col-start-1 flex min-w-0 md:row-start-1">
          <Skeleton className="h-4 w-20" />
        </span>
        <span className="col-start-1 flex min-w-0 flex-col gap-0.5 md:col-start-2 md:row-start-1">
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </span>
        <span className="col-start-1 flex min-w-0 md:col-start-3 md:row-start-1 md:justify-end">
          <Skeleton className="h-4 w-24" />
        </span>
        <span className="col-start-2 row-span-3 row-start-1 flex size-[var(--touch-target-min)] items-center justify-center self-center md:col-start-4 md:row-span-1">
          <Skeleton className="size-5" />
        </span>
      </div>
    </div>
  );
}

function ProductListSkeleton({
  audience,
}: {
  readonly audience: ReportSkeletonAudience;
}): JSX.Element {
  return (
    <section
      data-testid="weekly-skeleton-overview"
      data-layout-key="report-overview-band"
      data-layout-stability="position-width"
      className={REPORT_CARD_CLASS}
      aria-hidden="true"
    >
      <div className="flex flex-wrap items-center gap-x-3 py-1">
        <Skeleton className="h-7 w-40 max-w-full" />
        <Skeleton className="h-4 w-48 max-w-full" />
        {audience === "head" ? (
          <Skeleton className="ml-auto h-[var(--touch-target-min)] w-28 rounded-[var(--radius-pill)]" />
        ) : null}
      </div>
      <div data-testid="weekly-skeleton-overview-grid">
        {PRODUCT_ROW_KEYS.map((key) => (
          <ProductRowSkeleton key={key} />
        ))}
      </div>
    </section>
  );
}

function FormBodySkeleton({
  audience,
}: {
  readonly audience: ReportSkeletonAudience;
}): JSX.Element {
  return (
    <>
      <ReportTabsSkeleton audience={audience} />
      <ProductListSkeleton audience={audience} />
      <div
        data-testid="weekly-skeleton-body-continuation"
        data-layout-key="report-body-continuation"
        data-layout-stability="position-width"
        className="min-h-px space-y-4"
      />
      {audience === "viewer" ? <ViewerAcknowledgeSkeleton /> : null}
    </>
  );
}

function ViewerAcknowledgeSkeleton(): JSX.Element {
  return (
    <div
      data-testid="weekly-skeleton-acknowledge"
      className="flex flex-wrap items-center gap-3"
      aria-hidden="true"
    >
      <Skeleton className="h-7 w-24 rounded-[var(--radius-pill)] max-md:h-[var(--touch-target-min)]" />
      <Skeleton className="h-7 w-24 rounded-[var(--radius-pill)] max-md:h-[var(--touch-target-min)]" />
    </div>
  );
}

export function WeeklyReportSkeleton({
  mode = "form",
  audience = "head",
}: {
  readonly mode?: "form" | "slides";
  readonly audience?: ReportSkeletonAudience;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <div
      role="status"
      className="app-page-stack"
      aria-busy="true"
      aria-label={t("shell.loadingStatusReportAria")}
      data-testid="weekly-report-skeleton"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <ReportPageHeaderSkeleton audience={audience} view={mode} />
      {mode === "slides" ? (
        <>
          <SlidesTabsSkeleton />
          <SlideSkeleton announce={false} toolbar="none" />
        </>
      ) : (
        <FormBodySkeleton audience={audience} />
      )}
    </div>
  );
}
