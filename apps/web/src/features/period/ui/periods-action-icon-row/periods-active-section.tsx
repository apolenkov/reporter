import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

function PeriodsActiveContent({
  isLoading,
  isError,
  rows,
  rowActions,
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly rowActions: Omit<PeriodTableProps, "rows" | "testIdPrefix">;
}): JSX.Element {
  if (isLoading) {
    return (
      <div
        className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted-foreground)]"
        role="status"
        aria-busy="true"
        aria-label="Loading active periods"
        data-testid="periods-active-loading"
      >
        Loading…
      </div>
    );
  }
  if (isError) {
    return (
      <div
        className="rounded-[var(--radius)] border border-[var(--color-destructive)] p-6 text-center text-sm text-[var(--color-destructive)]"
        role="alert"
        data-testid="periods-active-error"
      >
        Active periods could not be loaded.
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div
        className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted-foreground)]"
        data-testid="periods-active-empty"
      >
        No active periods.
      </div>
    );
  }
  return <PeriodTable testIdPrefix="active" rows={rows} {...rowActions} />;
}

// Always rendered (unlike the collapsed-by-default archive section).
export function PeriodsActiveSection({
  isLoading,
  isError,
  rows,
  ...rowActions
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
} & Omit<PeriodTableProps, "rows" | "testIdPrefix">): JSX.Element {
  return (
    <section aria-labelledby="periods-active-heading" className="space-y-3">
      <header className="flex items-baseline justify-between">
        <h3
          id="periods-active-heading"
          className="font-[family-name:var(--font-sans)] text-base font-semibold text-[var(--color-foreground)]"
        >
          Active
        </h3>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          scheduled · open · published
        </span>
      </header>

      <PeriodsActiveContent
        isLoading={isLoading}
        isError={isError}
        rows={rows}
        rowActions={rowActions}
      />
    </section>
  );
}
