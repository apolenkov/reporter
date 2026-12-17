import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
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
  isLoading,
  isError,
  paging,
  rows,
  ...rowActions
}: {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly paging?: ArchivePaging;
  readonly rows: readonly PeriodListItem[];
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">): JSX.Element {
  const t = useTranslations("adminPeriod");
  return (
    <section aria-labelledby="periods-archive-heading" className="space-y-3">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-2 text-base font-semibold text-[var(--color-foreground)] hover:text-[var(--color-brand-accent)]"
          aria-expanded={expanded}
          aria-controls="periods-archive-body"
          data-testid="periods-archive-toggle"
        >
          <Chevron expanded={expanded} />
          <span id="periods-archive-heading">{t("archive.heading")}</span>
        </button>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {t("archive.stateLabel")}
        </span>
      </header>

      {expanded && (
        <div id="periods-archive-body" data-testid="periods-archive-body">
          <ArchiveBody
            isLoading={isLoading}
            isError={isError && !paging?.hasLoadedRows}
            rows={rows}
            {...rowActions}
          />
          {paging?.isFetchNextPageError && paging.hasLoadedRows && (
            <p role="alert" className="mt-3 text-sm text-[var(--color-destructive)]">
              {t("archive.loadMoreError")}
            </p>
          )}
          {paging?.hasNextPage && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={paging.onLoadMore}
                disabled={paging.isFetchingNextPage}
                className="min-h-[var(--touch-target-min)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
              >
                {paging.isFetchingNextPage ? t("archive.loading") : t("archive.loadMore")}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const PLACEHOLDER_CLASS =
  "rounded-[var(--radius)] border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted-foreground)]";

function ArchiveBody({
  isLoading,
  isError,
  rows,
  ...rowActions
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">) {
  const t = useTranslations("adminPeriod");
  if (isLoading) {
    return (
      <div
        className={PLACEHOLDER_CLASS}
        role="status"
        aria-busy="true"
        aria-label={t("archive.loadingAria")}
        data-testid="periods-archive-loading"
      >
        {t("archive.loadingArchive")}
      </div>
    );
  }
  if (isError) {
    return (
      <div
        className="rounded-[var(--radius)] border border-[var(--color-destructive)] p-6 text-center text-sm text-[var(--color-destructive)]"
        role="alert"
        data-testid="periods-archive-error"
      >
        {t("archive.error")}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className={PLACEHOLDER_CLASS} data-testid="periods-archive-empty">
        {t("archive.empty")}
      </div>
    );
  }
  return <PeriodTable testIdPrefix="archive" rows={rows} {...rowActions} />;
}
