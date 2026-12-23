"use client";

import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

function TableSkeleton() {
  const t = useTranslations("headDashboard");
  return (
    <div
      aria-label={t("trends.loadingDataAria")}
      className="h-64 w-full animate-pulse motion-reduce:animate-none rounded-md bg-muted/50"
      role="status"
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
  readonly title: string;
}

function TrendsSectionContent({
  children,
  emptyMessage,
  isError,
  isLoading,
  isRetrying,
  onRetry,
}: TrendsSectionProps) {
  if (isLoading) return <TableSkeleton />;
  if (isError) return <TrendsQueryIssue isRetrying={isRetrying} onRetry={onRetry} />;
  if (emptyMessage !== undefined)
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  return <div className="contents">{children}</div>;
}

export function TrendsSection(props: TrendsSectionProps): JSX.Element {
  const { headingId, title } = props;

  return (
    <section className="card-surface min-w-0 p-4 sm:p-6">
      <h2 id={headingId} className="section-title mb-3">
        {title}
      </h2>
      <TrendsSectionContent {...props} />
    </section>
  );
}
