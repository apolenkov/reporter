import type { PeriodListItem } from "@weeklyreport/shared";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

function PeriodsActiveContent({
  isLoading,
  isError,
  rows,
  rowActions,
  onRetry,
  onAdd,
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly onAdd?: (() => void) | undefined;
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
    return <PeriodsEmpty title={t("active.empty")} onAdd={onAdd} />;
  }
  return <PeriodTable testIdPrefix="active" rows={rows} {...rowActions} />;
}

// Without `onAdd` the list is only filtered out, so there is nothing to add.
function PeriodsEmpty({ title, onAdd }: { title: string; onAdd?: (() => void) | undefined }) {
  const t = useTranslations("adminPeriod");
  if (!onAdd) return <EmptyState title={title} data-testid="periods-active-empty" />;
  return (
    <SetupEmptyState
      title={title}
      needs={["groups", "users", "products"]}
      addLabel={t("tab.newPeriod")}
      onAdd={onAdd}
      testId="periods-active-empty"
    />
  );
}

// Always rendered (unlike the collapsed-by-default archive section).
export function PeriodsActiveSection({
  isLoading,
  isError,
  rows,
  stale,
  onRetry,
  onAdd,
  ...rowActions
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly stale?: { readonly updatedAt: number; readonly retrying: boolean } | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly onAdd?: (() => void) | undefined;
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
        onAdd={onAdd}
      />
    </section>
  );
}
