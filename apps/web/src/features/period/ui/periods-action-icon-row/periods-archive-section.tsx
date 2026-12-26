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
    <header className="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="bare"
        onClick={onToggle}
        className="flex items-center gap-2 text-base font-semibold text-[var(--color-foreground)] hover:text-[var(--color-brand-accent)] max-md:min-h-(--touch-target-min)"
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

function ArchivePageButton({ paging }: { readonly paging: ArchivePaging }) {
  const t = useTranslations("adminPeriod");
  const common = useTranslations("common");
  const label = paging.isFetchNextPageError ? common("actions.retry") : t("archive.loadMore");
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={paging.onLoadMore}
        busy={paging.isFetchingNextPage}
      >
        {paging.isFetchingNextPage ? t("archive.loading") : label}
      </Button>
    </div>
  );
}

function ArchivePagingFooter({ paging }: { readonly paging: ArchivePaging | undefined }) {
  const t = useTranslations("adminPeriod");
  return (
    <>
      {paging?.isFetchNextPageError && paging.hasLoadedRows && (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {t("archive.loadMoreError")}
        </p>
      )}
      {paging?.hasNextPage && <ArchivePageButton paging={paging} />}
    </>
  );
}

function ArchiveRefreshNotice({
  onRetry,
  retrying,
}: {
  readonly retrying: boolean;
  readonly onRetry: (() => void) | undefined;
}) {
  const t = useTranslations("adminPeriod");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-[var(--color-destructive)]">
        {t("archive.refreshError")}
      </p>
      {onRetry && (
        <Button type="button" size="touch" variant="outline" busy={retrying} onClick={onRetry}>
          {common("actions.retry")}
        </Button>
      )}
    </div>
  );
}

type ArchiveTableProps = Omit<PeriodTableProps, "rows" | "testIdPrefix">;

interface ArchiveBodyProps extends ArchiveTableProps {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly onRetry?: (() => void) | undefined;
}

interface ArchiveBodyState {
  readonly archiveCount: number | undefined;
  readonly hasNextPage: boolean;
}

interface PeriodsArchiveSectionProps extends ArchiveHeaderProps, ArchiveBodyProps {
  readonly retrying?: boolean;
  readonly paging?: ArchivePaging;
}

function ArchiveContents({
  retrying = false,
  archiveCount,
  isLoading,
  isError,
  paging,
  rows,
  onRetry,
  ...rowActions
}: Omit<PeriodsArchiveSectionProps, "expanded" | "onToggle">): JSX.Element {
  const hasLoadedData = paging?.hasLoadedRows ?? rows.length > 0;
  const refreshFailed = isError && hasLoadedData && !paging?.isFetchNextPageError;
  return (
    <div id="periods-archive-body" className="space-y-4" data-testid="periods-archive-body">
      <ArchiveBody
        isLoading={isLoading && !hasLoadedData}
        isError={isError && !hasLoadedData}
        archiveCount={archiveCount}
        hasNextPage={paging?.hasNextPage ?? false}
        rows={rows}
        onRetry={onRetry}
        {...rowActions}
      />
      {refreshFailed && <ArchiveRefreshNotice retrying={retrying} onRetry={onRetry} />}
      <ArchivePagingFooter paging={paging} />
    </div>
  );
}

// Caller gates the archive query on `expanded` — first fetch is on open.
export function PeriodsArchiveSection({
  expanded,
  onToggle,
  archiveCount,
  ...archive
}: PeriodsArchiveSectionProps): JSX.Element {
  return (
    <section aria-labelledby="periods-archive-heading" className="space-y-4">
      <ArchiveHeader expanded={expanded} onToggle={onToggle} archiveCount={archiveCount} />

      {expanded && <ArchiveContents archiveCount={archiveCount} {...archive} />}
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

function ArchiveEmpty({ archiveCount, hasNextPage }: ArchiveBodyState): JSX.Element {
  const t = useTranslations("adminPeriod");
  if (hasNextPage) {
    return <EmptyState title={t("archive.partial")} data-testid="periods-archive-empty" />;
  }
  const title =
    archiveCount !== undefined && archiveCount > 0 ? t("archive.emptySearch") : t("archive.empty");
  return <EmptyState title={title} data-testid="periods-archive-empty" />;
}

function ArchiveBody({
  isLoading,
  isError,
  archiveCount,
  hasNextPage,
  rows,
  onRetry,
  ...rowActions
}: ArchiveBodyProps & ArchiveBodyState) {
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
    return <ArchiveEmpty archiveCount={archiveCount} hasNextPage={hasNextPage} />;
  }
  return <PeriodTable testIdPrefix="archive" rows={rows} {...rowActions} />;
}
