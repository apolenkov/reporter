"use client";

import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { AnalyticsTableSkeleton } from "./analytics-table";

export interface TrendsSectionSkeleton {
  readonly summary: boolean;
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
