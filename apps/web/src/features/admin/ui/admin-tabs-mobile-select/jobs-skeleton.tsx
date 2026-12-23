"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

function JobsSkeletonHeader() {
  return (
    <div className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
      {Array.from({ length: 6 }, (_, col) => (
        <div
          key={col}
          className="h-4 w-20 animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

function JobsSkeletonRow() {
  return (
    <div className="grid grid-cols-6 gap-4 border-b border-[var(--color-border)] px-4 py-3 last:border-0">
      {Array.from({ length: 6 }, (_, col) => (
        <div
          key={col}
          className="h-4 w-full animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

export function JobsSkeleton(): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div
      className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)]"
      data-testid="jobs-loading-state"
      role="status"
      aria-label={t("jobs.loadingAria")}
      aria-live="polite"
    >
      <div className="min-w-[37rem]">
        <JobsSkeletonHeader />
        {Array.from({ length: 4 }, (_, row) => (
          <JobsSkeletonRow key={row} />
        ))}
      </div>
    </div>
  );
}
