import type { PeriodListItem } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { Chevron } from "./periods-tab-icons";
import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

export interface ArchivePaging {
  readonly hasLoadedRows: boolean;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  // Only a failed "Load more" deserves the inline banner; a background refetch
  // after archive/unarchive must not claim the next page failed.
  readonly isFetchNextPageError: boolean;
  readonly onLoadMore: () => void;
}

// Caller gates the archive query on `expanded` — first fetch is on open.
export function PeriodsArchiveSection({
  expanded,
  onToggle,
  archiveCount,
  isLoading,
  isError,
  paging,
  rows,
  onRetry,
  ...rowActions
}: {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly archiveCount?: number | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly paging?: ArchivePaging;
  readonly rows: readonly PeriodListItem[];
  readonly onRetry?: (() => void) | undefined;
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">): JSX.Element {
  const t = useTranslations("adminPeriod");
  return (
    <section aria-labelledby="periods-archive-heading" className="space-y-3">
      <header className="flex items-center justify-between">
        <Button
          type="button"
          variant="bare"
          onClick={onToggle}
          className="flex items-center gap-2 text-base font-semibold text-[var(--color-foreground)] hover:text-[var(--color-brand-accent)]"
          aria-expanded={expanded}
          aria-controls="periods-archive-body"
          data-testid="periods-archive-toggle"
        >
          <Chevron expanded={expanded} />
          <span id="periods-archive-heading">{t("archive.heading")}</span>
        </Button>
        {archiveCount !== undefined && (
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {t("archive.count", { count: archiveCount })}
          </span>
        )}
      </header>

      {expanded && (
        <div id="periods-archive-body" data-testid="periods-archive-body">
          <ArchiveBody
            isLoading={isLoading}
            isError={isError && !paging?.hasLoadedRows}
            rows={rows}
            onRetry={onRetry}
            {...rowActions}
          />
          {paging?.isFetchNextPageError && paging.hasLoadedRows && (
            <p role="alert" className="mt-3 text-sm text-[var(--color-destructive)]">
              {t("archive.loadMoreError")}
            </p>
          )}
          {paging?.hasNextPage && (
            <div className="mt-3 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={paging.onLoadMore}
                busy={paging.isFetchingNextPage}
              >
                {paging.isFetchingNextPage ? t("archive.loading") : t("archive.loadMore")}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ArchiveBody({
  isLoading,
  isError,
  rows,
  onRetry,
  ...rowActions
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly onRetry?: (() => void) | undefined;
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">) {
  const t = useTranslations("adminPeriod");
  if (isLoading) {
    return (
      <AdminTabSkeleton
        variant="table"
        label={t("archive.loadingAria")}
        testId="periods-archive-loading"
      />
    );
  }
  if (isError) {
    return (
      <div data-testid="periods-archive-error">
        <AdminQueryIssue description={t("archive.error")} onRetry={onRetry} />
      </div>
    );
  }
  if (rows.length === 0) {
    return <EmptyState title={t("archive.empty")} data-testid="periods-archive-empty" />;
  }
  return <PeriodTable testIdPrefix="archive" rows={rows} {...rowActions} />;
}
