"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

function JobsSkeletonHeader() {
  return (
    <div className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
      {Array.from({ length: 6 }, (_, col) => (
        <div key={col} className="skeleton h-4 w-full max-w-20" />
      ))}
    </div>
  );
}

function JobsSkeletonRow() {
  return (
    <div className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] px-4 py-3 last:border-0">
      {Array.from({ length: 6 }, (_, col) => (
        <div key={col} className="skeleton h-4 w-full" />
      ))}
    </div>
  );
}

export function JobsSkeleton(): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div
      className="min-w-0"
      data-testid="jobs-loading-state"
      role="status"
      aria-label={t("jobs.loadingAria")}
      aria-live="polite"
    >
      <JobsSkeletonHeader />
      {Array.from({ length: 4 }, (_, row) => (
        <JobsSkeletonRow key={row} />
      ))}
    </div>
  );
}
