import type { JSX } from "react";

const COLUMN_COUNT = 5;
const ROW_COUNT = 3;
const columns = Array.from({ length: COLUMN_COUNT }, (_, index) => index);
const rows = Array.from({ length: ROW_COUNT }, (_, index) => index);

export function ActionLogSkeleton(): JSX.Element {
  return (
    <div className="space-y-2" aria-hidden="true" data-testid="action-log-skeleton">
      {rows.map((row) => (
        <div key={row} className="grid grid-cols-5 gap-3">
          {columns.map((column) => (
            <div key={column} className="skeleton h-10 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
