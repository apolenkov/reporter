import { Button } from "@weeklyreport/ui/components/ui/button";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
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
      <Button
        type="button"
        variant="outline"
        busy={isLoading}
        pendingLabel={t("review.reopen.loading")}
        onClick={onLoadMore}
      >
        {t("review.reopen.loadMore")}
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
    <ErrorState
      size="compact"
      title={errorMessage}
      retryRef={focusOnMount ? focusRetry : undefined}
      retryLabel={isRetrying ? t("review.reopen.retrying") : t("review.reopen.retry")}
      retrying={isRetrying}
      onRetry={onRetry}
    />
  );
}
