import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useCallback } from "react";

import { useTranslations } from "../../../i18n/provider";

interface LoadMoreRequestsButtonProps {
  readonly isLoading: boolean;
  readonly onLoadMore: () => void;
}

export function LoadMoreRequestsButton({
  isLoading,
  onLoadMore,
}: LoadMoreRequestsButtonProps): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <div className="flex justify-center">
      <Button type="button" variant="outline" busy={isLoading} onClick={onLoadMore}>
        {isLoading ? t("review.reopen.loading") : t("review.reopen.loadMore")}
      </Button>
    </div>
  );
}

interface ReopenNextPageIssueProps {
  readonly focusOnMount: boolean;
  readonly errorMessage: string;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

export function ReopenNextPageIssue({
  focusOnMount,
  errorMessage,
  isRetrying,
  onRetry,
}: ReopenNextPageIssueProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const focusRetry = useCallback((element: HTMLButtonElement | null) => element?.focus(), []);

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] p-4 text-sm text-[var(--color-destructive)]"
    >
      <span>{errorMessage}</span>
      <Button
        ref={focusOnMount ? focusRetry : undefined}
        type="button"
        variant="outline"
        size="sm"
        busy={isRetrying}
        onClick={onRetry}
      >
        {isRetrying ? t("review.reopen.retrying") : t("review.reopen.retry")}
      </Button>
    </div>
  );
}
