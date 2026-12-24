"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SLIDE_ARTICLE_LAYOUT_KEY } from "./slide-layout";

function DensitySkeleton() {
  return (
    <div
      data-testid="slide-skeleton-density"
      className="inline-flex rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)] p-1"
    >
      <Skeleton className="h-[var(--toolbar-control-h)] w-24 rounded-[var(--radius-pill)]" />
      <Skeleton className="h-[var(--toolbar-control-h)] w-28 rounded-[var(--radius-pill)]" />
    </div>
  );
}

function HeadCarouselSkeleton() {
  return (
    <div data-testid="slide-skeleton-head-carousel" className="flex gap-2 overflow-x-auto pb-1">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex w-41.25 shrink-0 flex-col gap-1 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 py-2.5"
        >
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

function LeadCarouselSkeleton() {
  return (
    <div
      data-testid="slide-skeleton-lead-carousel"
      className="flex items-center justify-center gap-3"
    >
      <Skeleton className="size-11 rounded-[var(--radius-pill)]" />
      <Skeleton className="h-4 w-14" />
      <Skeleton className="size-11 rounded-[var(--radius-pill)]" />
    </div>
  );
}

function ColumnSkeleton() {
  return (
    <div data-testid="slide-skeleton-column" className="space-y-3">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-5/6" />
    </div>
  );
}

// The frame of the meeting slide: the scene proportions, or a page when narrow.
function ArticleSkeleton() {
  return (
    <div className="@container min-w-0" data-testid="slide-skeleton-scene">
      <article
        data-testid="slide-skeleton-article"
        data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
        data-layout-stability="position-width"
        className="flex flex-col gap-4 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] p-5 @5xl:min-h-[52.7778cqw]"
      >
        <div className="flex flex-wrap items-center gap-4 border-b border-[var(--color-border-subtle)] pb-3">
          <Skeleton className="h-9 w-28 rounded-[var(--radius-pill)]" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-5 w-48 max-w-full @5xl:ml-auto" />
        </div>
        <div className="grid grid-cols-1 gap-6 @5xl:grid-cols-3">
          <ColumnSkeleton />
          <ColumnSkeleton />
          <ColumnSkeleton />
        </div>
      </article>
    </div>
  );
}

export function SlideSkeleton({
  mode = "head",
  announce = true,
  toolbar,
}: {
  readonly mode?: "lead" | "head";
  readonly announce?: boolean;
  readonly toolbar: "density" | "fullscreen" | "none";
}): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <div
      className="min-w-0 max-w-full space-y-3"
      role={announce ? "status" : undefined}
      aria-busy={announce ? "true" : undefined}
      aria-label={announce ? t("carousel.loadingAria") : undefined}
      data-testid="slide-skeleton"
      data-layout-key="status-slide-deck"
      data-layout-stability="position-width"
    >
      {toolbar === "density" ? <DensitySkeleton /> : null}
      {toolbar === "fullscreen" ? (
        <Skeleton
          data-testid="slide-skeleton-fullscreen"
          className="h-[var(--toolbar-control-h)] w-48 rounded-[var(--radius-pill)]"
        />
      ) : null}
      {mode === "head" ? <HeadCarouselSkeleton /> : <LeadCarouselSkeleton />}
      <ArticleSkeleton />
    </div>
  );
}
