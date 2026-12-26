import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

type Catalog = "users" | "groups" | "products";

interface AdminTabSkeletonProps {
  readonly catalog?: Catalog | undefined;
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

function CatalogCard({ catalog }: { readonly catalog: Catalog }) {
  if (catalog === "products") {
    return (
      <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--color-border)] px-4 py-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-11 w-24 self-end" />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-x-3 border-b border-[var(--color-border)] px-3 py-3 last:border-0">
      <Skeleton className="col-span-full h-5 w-2/3" />
      <div className="col-span-full py-1">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-1 h-5 w-3/4" />
      </div>
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-10 w-full" />
      {catalog === "users" && <Skeleton className="col-span-full h-10 w-1/2" />}
      <Skeleton className="col-span-full mt-3 h-11 w-24 justify-self-end" />
    </div>
  );
}

function CatalogCards({ catalog }: { readonly catalog: Catalog }) {
  return (
    <div
      className="space-y-3 sm:hidden"
      data-testid="skeleton-cards"
      data-catalog={catalog}
      aria-hidden="true"
    >
      <div className="flex gap-2">
        <Skeleton className="h-11 flex-1" />
        <Skeleton className="h-11 w-24" />
      </div>
      <div
        className={
          catalog === "products"
            ? "space-y-3"
            : "rounded-[var(--radius)] border border-[var(--color-border)]"
        }
      >
        {tableBodyRowIndexes.map((row) => (
          <CatalogCard key={row} catalog={catalog} />
        ))}
      </div>
    </div>
  );
}

function TableGridSkeleton({ cards }: { readonly cards: boolean }) {
  return (
    <div
      className={`overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)] ${cards ? "max-sm:hidden" : ""}`}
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
export function AdminTabSkeleton({
  variant,
  label,
  testId,
  catalog,
}: AdminTabSkeletonProps): JSX.Element {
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
      {catalog && <CatalogCards catalog={catalog} />}
      <TableGridSkeleton cards={catalog !== undefined} />
    </div>
  );
}
