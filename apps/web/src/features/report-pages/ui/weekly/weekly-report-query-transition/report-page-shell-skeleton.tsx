"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { ReportPageArrowsSkeleton } from "../../report-page/report-page-header";

export type ReportSkeletonAudience = "head" | "viewer";
export type ReportSkeletonView = "form" | "slides";

interface ReportShellSkeletonProps {
  readonly audience: ReportSkeletonAudience;
  readonly view: ReportSkeletonView;
}

function ActionSkeleton({ audience }: { readonly audience: ReportSkeletonAudience }): JSX.Element {
  const width = audience === "head" ? "sm:w-36" : "sm:w-28 lg:w-8";
  return <Skeleton className={`h-[var(--toolbar-control-h)] rounded-[var(--radius)] ${width}`} />;
}

function HeaderActionsSkeleton({ audience, view }: ReportShellSkeletonProps): JSX.Element {
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2 max-md:contents">
      {view === "form" ? (
        <Skeleton className="hidden h-[var(--touch-target-min)] w-28 rounded-[var(--radius-pill)] md:block" />
      ) : null}
      <span className="max-md:ml-auto">
        <Skeleton className="size-[var(--touch-target-min)] rounded-[var(--radius-pill)]" />
      </span>
      <div className="max-md:order-1 max-md:basis-full">
        <div
          data-testid="weekly-skeleton-document-actions"
          className="flex min-w-0 flex-wrap items-center justify-start gap-1.5 sm:justify-end max-sm:grid max-sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]"
        >
          <ActionSkeleton audience={audience} />
        </div>
      </div>
    </div>
  );
}

function StatusSkeleton({ audience }: { readonly audience: ReportSkeletonAudience }): JSX.Element {
  return (
    <div
      data-testid="weekly-skeleton-status"
      className="basis-full max-md:order-2"
      aria-hidden="true"
    >
      <Skeleton className="h-4 w-72 max-w-full" />
      {audience === "head" ? <Skeleton className="mt-0.5 h-4 w-56 max-w-full" /> : null}
    </div>
  );
}

export function ReportPageHeaderSkeleton({
  audience,
  view,
}: ReportShellSkeletonProps): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <header
      data-testid="weekly-skeleton-header"
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <h1 className="sr-only">{t("shell.statusReport")}</h1>
      <Skeleton aria-hidden="true" className="h-7 w-40 max-w-full md:h-8" />
      <div className="flex items-center">
        <ReportPageArrowsSkeleton testId="weekly-skeleton-period-navigation" />
      </div>
      <HeaderActionsSkeleton audience={audience} view={view} />
      <StatusSkeleton audience={audience} />
    </header>
  );
}

function ScopeTabsSkeleton(): JSX.Element {
  return (
    <div className="flex gap-6" aria-hidden="true">
      <Skeleton className="h-[var(--touch-target-min)] w-16 rounded-none" />
      <Skeleton className="h-[var(--touch-target-min)] w-12 rounded-none" />
    </div>
  );
}

function ReviewToggleSkeleton(): JSX.Element {
  return (
    <div className="max-md:basis-full max-md:py-2 md:-mb-px" aria-hidden="true">
      <div className="flex w-fit rounded-[var(--radius)] border border-[var(--color-border)] p-px md:gap-6 md:rounded-none md:border-0 md:p-0">
        <Skeleton className="h-[var(--touch-target-min)] w-14 rounded-none" />
        <Skeleton className="h-[var(--touch-target-min)] w-16 rounded-none" />
      </div>
    </div>
  );
}

export function ReportTabsSkeleton({
  audience,
}: {
  readonly audience: ReportSkeletonAudience;
}): JSX.Element {
  return (
    <div
      data-testid="weekly-skeleton-context-toolbar"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--color-border-subtle)]"
    >
      <ScopeTabsSkeleton />
      {audience === "head" ? <ReviewToggleSkeleton /> : null}
    </div>
  );
}

export function SlidesTabsSkeleton(): JSX.Element {
  return (
    <div
      data-testid="weekly-skeleton-view-tabs"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      <ScopeTabsSkeleton />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <div className="flex gap-6" aria-hidden="true">
          <Skeleton className="h-[var(--touch-target-min)] w-12 rounded-none" />
          <Skeleton className="h-[var(--touch-target-min)] w-14 rounded-none" />
        </div>
        <Skeleton className="h-[var(--touch-target-min)] w-48 rounded-[var(--radius-pill)]" />
      </div>
    </div>
  );
}
