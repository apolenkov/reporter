"use client";

import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { useLayoutEffect, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AnalyticsTableSkeleton } from "../analytics-table";

interface TrendsSectionSkeleton {
  readonly summary: boolean | JSX.Element;
  readonly hintClassName?: string | undefined;
}

function TableSkeleton({
  skeleton,
}: {
  readonly skeleton: TrendsSectionSkeleton | undefined;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <AnalyticsTableSkeleton
      label={t("trends.loadingDataAria")}
      summary={skeleton?.summary ?? false}
      hintClassName={skeleton?.hintClassName}
    />
  );
}

function TrendsQueryIssue({
  isRetrying,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  return (
    <ErrorState
      title={t("trends.loadTrendError")}
      retrying={isRetrying}
      retryLabel={isRetrying ? t("trends.retrying") : tc("actions.retry")}
      onRetry={onRetry}
    />
  );
}

interface TrendsSectionProps {
  readonly children: ReactNode;
  readonly emptyMessage?: string | undefined;
  readonly headingId: string;
  readonly isError: boolean;
  readonly isLoading: boolean;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
  readonly skeleton?: TrendsSectionSkeleton | undefined;
  readonly title: string;
}

function TrendsSectionContent({
  children,
  emptyMessage,
  isError,
  isLoading,
  isRetrying,
  onRetry,
  skeleton,
}: TrendsSectionProps) {
  if (isLoading) return <TableSkeleton skeleton={skeleton} />;
  if (isError) return <TrendsQueryIssue isRetrying={isRetrying} onRetry={onRetry} />;
  if (emptyMessage !== undefined)
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  return <div className="contents">{children}</div>;
}

function pendingHeight(settled: DOMRect | null, bounds: DOMRect): string {
  // A new width may wrap the content differently; do not reserve its old height.
  return settled?.width === bounds.width && settled.height > 0 ? `${settled.height}px` : "";
}

function useSettledSectionHeight(isLoading: boolean) {
  const sectionRef = useRef<HTMLElement>(null);
  const settledBounds = useRef<DOMRect | null>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (section === null) return;
    const update = (): void => {
      const bounds = section.getBoundingClientRect();
      if (!isLoading) {
        settledBounds.current = bounds;
        return;
      }
      const height = pendingHeight(settledBounds.current, bounds);
      section.style.height = height;
      // Only the pending skeleton may be clipped; actual data is unconstrained.
      section.style.overflow = height === "" ? "" : "clip";
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(section);
    return () => {
      observer?.disconnect();
      section.style.height = "";
      section.style.overflow = "";
    };
  });

  return sectionRef;
}

export function TrendsSection(props: TrendsSectionProps): JSX.Element {
  const { headingId, title, isLoading } = props;
  const sectionRef = useSettledSectionHeight(isLoading);
  return (
    <section ref={sectionRef} className="card-surface min-w-0 p-4 sm:p-6">
      <h2 id={headingId} className="section-title mb-3">
        {title}
      </h2>
      <TrendsSectionContent {...props} />
    </section>
  );
}
