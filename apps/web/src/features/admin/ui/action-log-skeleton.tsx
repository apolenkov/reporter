import type { JSX } from "react";
export function ActionLogSkeleton(): JSX.Element {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="skeleton h-10 w-full" />
      <div className="skeleton h-10 w-full" />
      <div className="skeleton h-10 w-3/4" />
    </div>
  );
}
