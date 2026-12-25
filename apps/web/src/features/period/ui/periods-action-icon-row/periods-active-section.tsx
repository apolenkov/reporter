import type { PeriodListItem } from "@weeklyreport/shared";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { SharedStaleNotice } from "../../../../shared/ui/feedback/stale-data/shared-stale-notice";
import { PeriodTable, type PeriodTableProps } from "./periods-tab-table";

interface PeriodsActiveContentProps {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly onAdd?: (() => void) | undefined;
  readonly rowActions: Omit<PeriodTableProps, "rows" | "testIdPrefix">;
  readonly onRetry?: (() => void) | undefined;
}

interface ActivePeriodTableProps {
  readonly rows: readonly PeriodListItem[];
  readonly rowActions: Omit<PeriodTableProps, "rows" | "testIdPrefix">;
}

function ActivePeriodTable(props: ActivePeriodTableProps) {
  const actions = props.rowActions;
  return (
    <PeriodTable
      testIdPrefix="active"
      rows={props.rows}
      timeZone={actions.timeZone}
      now={actions.now}
      onPublish={actions.onPublish}
      onReopen={actions.onReopen}
      onArchive={actions.onArchive}
      onUnarchive={actions.onUnarchive}
      onDelete={actions.onDelete}
      onEdit={actions.onEdit}
    />
  );
}

function PeriodsActiveContent(props: PeriodsActiveContentProps) {
  const t = useTranslations("adminPeriod");
  if (props.isLoading) {
    return (
      <AdminTabSkeleton
        variant="table"
        label={t("active.loadingAria")}
        testId="periods-active-loading"
      />
    );
  }
  if (props.isError) {
    return (
      <div data-testid="periods-active-error">
        <AdminQueryIssue description={t("active.error")} onRetry={props.onRetry} />
      </div>
    );
  }
  if (props.rows.length === 0) {
    return <PeriodsEmpty title={t("active.empty")} onAdd={props.onAdd} />;
  }
  return <ActivePeriodTable rows={props.rows} rowActions={props.rowActions} />;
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

interface PeriodsActiveSectionProps extends Omit<PeriodTableProps, "rows" | "testIdPrefix"> {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly rows: readonly PeriodListItem[];
  readonly stale?: { readonly updatedAt: number; readonly retrying: boolean } | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly onAdd?: (() => void) | undefined;
}

function ActiveHeading() {
  const t = useTranslations("adminPeriod");
  return (
    <header>
      <h3
        id="periods-active-heading"
        className="text-base font-semibold text-[var(--color-foreground)]"
      >
        {t("active.heading")}
      </h3>
    </header>
  );
}

// Always rendered (unlike the collapsed-by-default archive section).
export function PeriodsActiveSection(props: PeriodsActiveSectionProps): JSX.Element {
  const { isLoading, isError, rows, stale, onRetry, onAdd, ...rowActions } = props;
  return (
    <section aria-labelledby="periods-active-heading" className="space-y-3">
      <ActiveHeading />

      {stale && onRetry ? (
        <SharedStaleNotice
          updatedAt={stale.updatedAt}
          retrying={stale.retrying}
          onRetry={onRetry}
        />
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
