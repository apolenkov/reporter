"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useCallback } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";

interface ReopenRequestsListQuery {
  readonly error: unknown;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly isFetchNextPageError: boolean;
  readonly isFetchingNextPage: boolean;
  readonly hasNextPage: boolean;
  readonly fetchNextPage: (options: { cancelRefetch: boolean }) => unknown;
  readonly refetch: (options: { cancelRefetch: boolean }) => unknown;
}

export function ReopenRequestsLoading(): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <section
      className="min-h-28 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4"
      role="status"
      aria-busy="true"
      aria-label={t("reopen.loadingAria")}
    >
      <div className="h-5 w-40 animate-pulse motion-reduce:animate-none rounded bg-[var(--color-surface-hover)]" />
      <div className="mt-4 h-12 w-full animate-pulse motion-reduce:animate-none rounded bg-[var(--color-surface-hover)]" />
    </section>
  );
}

export function pendingCountLabel(
  countQuery: {
    readonly data: { readonly count: number } | undefined;
    readonly isError: boolean;
  },
  loaded: number,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "headDashboard");
  if (countQuery.data !== undefined)
    return t("reopen.pendingCount", { count: countQuery.data.count });
  return countQuery.isError
    ? t("reopen.countUnavailable", { loaded })
    : t("reopen.countLoading", { loaded });
}

export function ReopenRequestsPaging({
  listQuery,
}: {
  readonly listQuery: ReopenRequestsListQuery;
}): JSX.Element | null {
  if (listQuery.isError) {
    return (
      <DashboardNextPageIssue
        focusOnMount={listQuery.isFetchNextPageError}
        error={listQuery.error}
        isRetrying={listQuery.isFetching}
        onRetry={() => {
          if (listQuery.isFetchNextPageError) {
            void listQuery.fetchNextPage({ cancelRefetch: false });
          } else {
            void listQuery.refetch({ cancelRefetch: false });
          }
        }}
      />
    );
  }
  if (listQuery.hasNextPage) {
    return (
      <DashboardLoadMore
        isLoading={listQuery.isFetchingNextPage}
        onLoadMore={() => {
          void listQuery.fetchNextPage({ cancelRefetch: false });
        }}
      />
    );
  }
  return null;
}

function DashboardLoadMore({
  isLoading,
  onLoadMore,
}: {
  readonly isLoading: boolean;
  readonly onLoadMore: () => void;
}) {
  const t = useTranslations("headDashboard");
  return (
    <div className="mt-4 flex justify-center">
      <Button type="button" variant="outline" busy={isLoading} onClick={onLoadMore}>
        {isLoading ? t("reopen.loading") : t("reopen.loadMore")}
      </Button>
    </div>
  );
}

function DashboardNextPageIssue({
  focusOnMount,
  error,
  isRetrying,
  onRetry,
}: {
  readonly focusOnMount: boolean;
  readonly error: unknown;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const focusRetry = useCallback((element: HTMLButtonElement | null) => element?.focus(), []);

  return (
    <div
      role="alert"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] p-3 text-sm text-[var(--color-destructive)]"
    >
      <span>{formatClientErrorMessage(t("reopen.someFailed"), error, locale)}</span>
      <Button
        ref={focusOnMount ? focusRetry : undefined}
        type="button"
        variant="outline"
        size="sm"
        busy={isRetrying}
        onClick={onRetry}
      >
        {isRetrying ? t("reopen.retrying") : tc("actions.retry")}
      </Button>
    </div>
  );
}
