import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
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
  const t = useTranslations("adminPeriod");
  if (isLoading) {
    return (
      <div
        className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted-foreground)]"
        role="status"
        aria-busy="true"
        aria-label={t("active.loadingAria")}
        data-testid="periods-active-loading"
      >
        {t("active.loading")}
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
        {t("active.error")}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div
        className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted-foreground)]"
        data-testid="periods-active-empty"
      >
        {t("active.empty")}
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
  const t = useTranslations("adminPeriod");
  return (
    <section aria-labelledby="periods-active-heading" className="space-y-3">
      <header className="flex items-baseline justify-between">
        <h3
          id="periods-active-heading"
          className="font-[family-name:var(--font-sans)] text-base font-semibold text-[var(--color-foreground)]"
        >
          {t("active.heading")}
        </h3>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {t("active.statesSummary")}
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
