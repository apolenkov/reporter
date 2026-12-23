import type { PeriodListItem } from "@weeklyreport/shared";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

function PeriodsActiveContent({
  isLoading,
  isError,
  rows,
  rowActions,
  onRetry,
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly rowActions: Omit<PeriodTableProps, "rows" | "testIdPrefix">;
  readonly onRetry?: (() => void) | undefined;
}): JSX.Element {
  const t = useTranslations("adminPeriod");
  if (isLoading) {
    return (
      <AdminTabSkeleton
        variant="table"
        label={t("active.loadingAria")}
        testId="periods-active-loading"
      />
    );
  }
  if (isError) {
    return (
      <div data-testid="periods-active-error">
        <AdminQueryIssue description={t("active.error")} onRetry={onRetry} />
      </div>
    );
  }
  if (rows.length === 0) {
    return <EmptyState title={t("active.empty")} data-testid="periods-active-empty" />;
  }
  return <PeriodTable testIdPrefix="active" rows={rows} {...rowActions} />;
}

// Always rendered (unlike the collapsed-by-default archive section).
export function PeriodsActiveSection({
  isLoading,
  isError,
  rows,
  stale,
  onRetry,
  ...rowActions
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly stale?: { readonly updatedAt: number; readonly retrying: boolean } | undefined;
  readonly onRetry?: (() => void) | undefined;
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">): JSX.Element {
  const t = useTranslations("adminPeriod");
  return (
    <section aria-labelledby="periods-active-heading" className="space-y-3">
      <header>
        <h3
          id="periods-active-heading"
          className="text-base font-semibold text-[var(--color-foreground)]"
        >
          {t("active.heading")}
        </h3>
      </header>

      {stale && onRetry ? (
        <StaleDataNotice updatedAt={stale.updatedAt} retrying={stale.retrying} onRetry={onRetry} />
      ) : null}

      <PeriodsActiveContent
        isLoading={isLoading}
        isError={isError}
        rows={rows}
        rowActions={rowActions}
        onRetry={onRetry}
      />
    </section>
  );
}
