"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PeriodNavigationSkeleton } from "../../../../period";
import { SlideSkeleton } from "../../../../slides";

// The initial request has no data-derived layout shape. Reserve the complete
// full-report overview and do not speculate about dynamic sections below.
const PORTFOLIO_CARD_COUNT = 15;

function HeaderTitleSkeleton() {
  const t = useTranslations("headReports");
  return (
    <>
      <h1 className="sr-only">{t("shell.statusReport")}</h1>
      <Skeleton aria-hidden="true" className="h-8 w-40" />
    </>
  );
}

function ViewerContextSkeleton() {
  return (
    <div
      data-testid="weekly-skeleton-header-context"
      className="flex h-6 min-w-0 items-center gap-2"
    >
      <Skeleton className="h-4 w-44" />
      <Skeleton className="h-6 w-20 rounded-[var(--radius-pill)]" />
    </div>
  );
}

function HeaderContextSkeleton({
  audience,
  mode,
}: {
  readonly audience: "head" | "viewer";
  readonly mode: "form" | "slides";
}) {
  if (audience === "viewer") return <ViewerContextSkeleton />;

  return (
    <div
      data-testid="weekly-skeleton-header-context"
      className={`flex h-10 min-w-0 items-start gap-2 sm:h-5 sm:items-center ${mode === "slides" ? "w-96 max-w-full" : ""}`}
    >
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-1 h-2 w-2 sm:mt-0" />
      <div className="space-y-1 sm:space-y-0">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-20 sm:hidden" />
      </div>
    </div>
  );
}

function headerActionWidths(
  audience: "head" | "viewer",
  mode: "form" | "slides",
): readonly string[] {
  if (audience === "viewer") return ["w-11"];
  if (mode === "slides") return ["w-11", "w-36"];
  return ["w-11", "w-28", "w-36"];
}

function headerHeightClass(audience: "head" | "viewer", mode: "form" | "slides"): string {
  if (mode !== "slides") return "max-[40.0625rem]:min-h-32";
  if (audience === "head") return "min-h-36 sm:min-h-0";
  return "min-h-32 sm:min-h-0";
}

function HeaderActionsSkeleton({ widths }: { readonly widths: readonly string[] }) {
  return (
    <div
      data-testid="weekly-skeleton-document-actions"
      className="flex min-w-0 flex-wrap items-center justify-end gap-1.5"
    >
      {widths.map((width) => (
        <Skeleton
          key={width}
          className={`h-[var(--toolbar-control-h)] ${width} rounded-[var(--radius-pill)]`}
        />
      ))}
    </div>
  );
}

function HeaderSkeleton({
  audience,
  mode,
}: {
  readonly audience: "head" | "viewer";
  readonly mode: "form" | "slides";
}) {
  const actionWidths = headerActionWidths(audience, mode);
  const slidesHeight = headerHeightClass(audience, mode);
  return (
    <header
      data-testid="weekly-skeleton-header"
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className={`flex flex-wrap items-center justify-between gap-4 ${slidesHeight}`}
    >
      <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-3 sm:basis-auto">
        <HeaderTitleSkeleton />
        {mode === "form" ? (
          <Skeleton
            data-testid="weekly-skeleton-status"
            className="h-6 w-32 rounded-[var(--radius-pill)]"
          />
        ) : null}
        <HeaderContextSkeleton audience={audience} mode={mode} />
      </div>
      <HeaderActionsSkeleton widths={actionWidths} />
    </header>
  );
}

function ContextToolbarSkeleton() {
  return (
    <div
      data-testid="weekly-skeleton-context-toolbar"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex min-w-0 flex-wrap items-center justify-start gap-1.5 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-hover)]/70 px-2 py-1.5"
    >
      <PeriodNavigationSkeleton testId="weekly-period-navigation-skeleton" />
      <Skeleton className="h-[var(--toolbar-control-h)] w-10 rounded-[var(--radius-pill)]" />
      <div className="grow max-md:hidden" aria-hidden="true" />
      <div className="contents">
        <Skeleton className="h-[var(--toolbar-control-h)] w-28 rounded-[var(--radius-pill)]" />
        <Skeleton className="h-[var(--toolbar-control-h)] w-36 rounded-[var(--radius-pill)]" />
        <Skeleton className="h-[var(--toolbar-control-h)] w-24 rounded-[var(--radius-pill)]" />
      </div>
    </div>
  );
}

function ViewerAcknowledgeSkeleton() {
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

function PortfolioCardSkeleton() {
  return (
    <div className="flex min-h-[var(--touch-target-min)] w-full items-center gap-2 rounded-[var(--radius)] bg-[var(--color-surface-skeleton)] px-3 py-2">
      <Skeleton className="h-4 w-4 rounded-full" />
      <Skeleton className="h-4 w-32 max-w-full" />
    </div>
  );
}

function PortfolioSkeleton() {
  return (
    <section
      data-testid="weekly-skeleton-overview"
      data-layout-key="report-overview-band"
      data-layout-stability="position-width"
      className="card-surface mt-4"
    >
      <div className="flex w-full items-center justify-between p-4">
        <div className="w-full">
          <div className="flex items-center gap-3">
            <Skeleton className="h-5 w-5 rounded-sm" />
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="mt-1 h-4 w-72 max-w-full" />
        </div>
      </div>
      <div
        data-testid="weekly-skeleton-overview-grid"
        className="grid gap-1.5 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {Array.from({ length: PORTFOLIO_CARD_COUNT }, (_, index) => (
          <PortfolioCardSkeleton key={index} />
        ))}
      </div>
    </section>
  );
}

function FormBodySkeleton() {
  return (
    <>
      <PortfolioSkeleton />
      <div
        data-testid="weekly-skeleton-body-continuation"
        data-layout-key="report-body-continuation"
        data-layout-stability="position-width"
        className="min-h-px space-y-4"
      />
    </>
  );
}

function BodySkeleton({
  audience,
  mode,
}: {
  readonly audience: "head" | "viewer";
  readonly mode: "form" | "slides";
}) {
  if (mode === "slides") {
    const toolbar = audience === "head" ? "none" : "fullscreen";
    return <SlideSkeleton mode="head" announce={false} toolbar={toolbar} />;
  }
  return (
    <>
      <FormBodySkeleton />
      {audience === "viewer" ? <ViewerAcknowledgeSkeleton /> : null}
    </>
  );
}

export function WeeklyReportSkeleton({
  mode = "form",
  audience = "head",
}: {
  readonly mode?: "form" | "slides";
  readonly audience?: "head" | "viewer";
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <div
      role="status"
      className="space-y-4"
      aria-busy="true"
      aria-label={t("shell.loadingStatusReportAria")}
      data-testid="weekly-report-skeleton"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <HeaderSkeleton audience={audience} mode={mode} />
      <ContextToolbarSkeleton />
      <BodySkeleton audience={audience} mode={mode} />
    </div>
  );
}
