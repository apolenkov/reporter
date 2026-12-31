"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SLIDE_ARTICLE_LAYOUT_KEY } from "./slide-layout";

function StripSkeleton() {
  return (
    <div data-testid="slide-skeleton-strip" className="flex gap-2 overflow-x-auto pb-1">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex w-41.25 shrink-0 flex-col gap-2 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 py-1.5"
        >
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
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
function ArticleSkeleton({ weekly }: { readonly weekly: boolean }) {
  return (
    <div className="@container min-w-0" data-testid="slide-skeleton-scene">
      <article
        data-testid="slide-skeleton-article"
        data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
        data-layout-stability="position-width"
        className={`flex flex-col gap-4 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] p-5 ${weekly ? "" : "@5xl:min-h-[52.7778cqw]"}`}
      >
        <div className="flex flex-wrap items-center gap-4 border-b border-[var(--color-border-subtle)] pb-3">
          <Skeleton className="h-9 w-28 rounded-[var(--radius-pill)]" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-5 w-48 max-w-full @5xl:ml-auto" />
        </div>
        <div
          className={
            weekly ? "grid gap-4 @3xl:grid-cols-2" : "grid grid-cols-1 gap-6 @5xl:grid-cols-3"
          }
        >
          <ColumnSkeleton />
          <ColumnSkeleton />
          {weekly ? null : <ColumnSkeleton />}
        </div>
      </article>
    </div>
  );
}

interface SlideSkeletonProps {
  readonly announce?: boolean;
  readonly toolbar: "fullscreen" | "none" | "lead";
}

export function SlideSkeleton({ announce = true, toolbar }: SlideSkeletonProps): JSX.Element {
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
      {toolbar === "fullscreen" ? (
        <Skeleton
          data-testid="slide-skeleton-fullscreen"
          className="h-[var(--toolbar-control-h)] w-48 rounded-[var(--radius-pill)]"
        />
      ) : null}
      {toolbar === "lead" ? (
        <Skeleton data-testid="slide-skeleton-strip" className="h-11 w-full" />
      ) : (
        <StripSkeleton />
      )}
      <ArticleSkeleton weekly={toolbar === "lead"} />
    </div>
  );
}
