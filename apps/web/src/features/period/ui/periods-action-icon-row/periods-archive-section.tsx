import type { PeriodListItem } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { Chevron } from "./periods-tab-icons";
import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

interface ArchivePaging {
  readonly hasLoadedRows: boolean;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  // Only a failed "Load more" deserves the inline banner; a background refetch
  // after archive/unarchive must not claim the next page failed.
  readonly isFetchNextPageError: boolean;
  readonly onLoadMore: () => void;
}

interface ArchiveHeaderProps {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly archiveCount?: number | undefined;
}

function ArchiveHeader({ expanded, onToggle, archiveCount }: ArchiveHeaderProps) {
  const t = useTranslations("adminPeriod");
  return (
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
  );
}

function ArchivePagingFooter({ paging }: { readonly paging: ArchivePaging | undefined }) {
  const t = useTranslations("adminPeriod");
  return (
    <>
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
    </>
  );
}

type ArchiveTableProps = Omit<PeriodTableProps, "rows" | "testIdPrefix">;

interface ArchiveBodyProps extends ArchiveTableProps {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly onRetry?: (() => void) | undefined;
}

interface PeriodsArchiveSectionProps extends ArchiveHeaderProps, ArchiveBodyProps {
  readonly paging?: ArchivePaging;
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
}: PeriodsArchiveSectionProps): JSX.Element {
  return (
    <section aria-labelledby="periods-archive-heading" className="space-y-3">
      <ArchiveHeader expanded={expanded} onToggle={onToggle} archiveCount={archiveCount} />

      {expanded && (
        <div id="periods-archive-body" data-testid="periods-archive-body">
          <ArchiveBody
            isLoading={isLoading}
            isError={isError && !paging?.hasLoadedRows}
            rows={rows}
            onRetry={onRetry}
            {...rowActions}
          />
          <ArchivePagingFooter paging={paging} />
        </div>
      )}
    </section>
  );
}

function ArchiveError({ onRetry }: { readonly onRetry: (() => void) | undefined }) {
  const t = useTranslations("adminPeriod");
  return (
    <div data-testid="periods-archive-error">
      <AdminQueryIssue description={t("archive.error")} onRetry={onRetry} />
    </div>
  );
}

function ArchiveBody({ isLoading, isError, rows, onRetry, ...rowActions }: ArchiveBodyProps) {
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
  if (isError) return <ArchiveError onRetry={onRetry} />;
  if (rows.length === 0) {
    return <EmptyState title={t("archive.empty")} data-testid="periods-archive-empty" />;
  }
  return <PeriodTable testIdPrefix="archive" rows={rows} {...rowActions} />;
}
