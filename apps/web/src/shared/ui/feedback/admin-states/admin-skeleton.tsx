import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface AdminTabSkeletonProps {
  readonly variant: "table" | "form";
  readonly label?: string | undefined;
  readonly testId?: string | undefined;
}

const FORM_FIELD_COUNT = 4;
const TABLE_COLUMN_COUNT = 6;
const TABLE_BODY_ROW_COUNT = 6;

const formFieldIndexes = Array.from({ length: FORM_FIELD_COUNT }, (_, i) => i);
const tableColumnIndexes = Array.from({ length: TABLE_COLUMN_COUNT }, (_, i) => i);
const tableBodyRowIndexes = Array.from({ length: TABLE_BODY_ROW_COUNT }, (_, i) => i);

interface SkeletonStatus {
  readonly loadingLabel: string;
  readonly testId: string | undefined;
}

function FormSkeleton({ loadingLabel, testId }: SkeletonStatus) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={loadingLabel}
      className="max-w-lg space-y-5"
      {...(testId === undefined ? {} : { "data-testid": testId })}
    >
      {formFieldIndexes.map((row) => (
        <div key={row} className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-10 w-32" />
    </div>
  );
}

function TableGridSkeleton() {
  return (
    <div
      className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)]"
      data-testid="skeleton-table-grid"
    >
      <div className="min-w-[36rem]">
        <div className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
          {tableColumnIndexes.map((col) => (
            <Skeleton key={col} className="h-4 w-24" />
          ))}
        </div>
        {tableBodyRowIndexes.map((row) => (
          <div
            key={row}
            className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] px-4 py-5 last:border-0"
          >
            {tableColumnIndexes.map((col) => (
              <Skeleton key={col} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Stable placeholders preserve the form/table shape while the snapshot loads.
export function AdminTabSkeleton({ variant, label, testId }: AdminTabSkeletonProps): JSX.Element {
  const t = useTranslations("adminOps");
  const loadingLabel = label ?? t("actionLog.loading");
  if (variant === "form") return <FormSkeleton loadingLabel={loadingLabel} testId={testId} />;

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={loadingLabel}
      className="space-y-4"
      {...(testId === undefined ? {} : { "data-testid": testId })}
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-11 w-32 rounded-[var(--radius-pill)]" />
      </div>
      <TableGridSkeleton />
    </div>
  );
}
