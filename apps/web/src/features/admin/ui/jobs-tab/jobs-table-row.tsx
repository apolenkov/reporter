"use client";

import type { FailedJob } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatDateTime } from "../../../../shared/lib/format/format-date";
import { truncate } from "../../model/action-log-format";

const MAX_ERROR_REASON_LENGTH = 80;

// The guard stays here: a queued-but-unstamped job carries 0, which
// `formatDateTime` would render as the epoch rather than as "no timestamp".
function formatTimestamp(ms: number, locale: AppLocale): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  return formatDateTime(new Date(ms), locale);
}

interface JobsTableRowProps {
  readonly job: FailedJob;
  readonly isExpanded: boolean;
  readonly isRetrying: boolean;
  readonly retryDisabled: boolean;
  readonly isRemoving: boolean;
  readonly removeDisabled: boolean;
  readonly onToggleExpand: (jobId: string) => void;
  readonly onRetry: (jobId: string) => void;
  readonly onRemove: (jobId: string) => void;
}

// Long failure reasons collapse to one truncated line; the toggle appears only
// when truncation actually dropped something.
function JobErrorCell({
  jobId,
  failedReason,
  isExpanded,
  onToggleExpand,
}: {
  readonly jobId: string;
  readonly failedReason: string;
  readonly isExpanded: boolean;
  readonly onToggleExpand: (jobId: string) => void;
}) {
  const t = useTranslations("adminOps");
  const reason = failedReason;
  const truncated = truncate(reason, MAX_ERROR_REASON_LENGTH);
  const canExpand = reason !== truncated;

  return (
    <td className="px-4 py-3 text-[var(--color-foreground)]">
      <div
        className={
          isExpanded ? "whitespace-pre-wrap break-words text-compact" : "truncate text-compact"
        }
      >
        {isExpanded ? reason : truncated}
      </div>
      {canExpand && (
        <button
          type="button"
          onClick={() => onToggleExpand(jobId)}
          className="mt-1 text-compact font-semibold text-[var(--color-brand-accent)] hover:underline"
          aria-expanded={isExpanded}
          aria-label={
            isExpanded
              ? t("jobs.collapseErrorAria", { id: jobId })
              : t("jobs.expandErrorAria", { id: jobId })
          }
        >
          {isExpanded ? t("jobs.collapse") : t("jobs.expand")}
        </button>
      )}
    </td>
  );
}

export function JobsTableRow({
  job,
  isExpanded,
  isRetrying,
  retryDisabled,
  isRemoving,
  removeDisabled,
  onToggleExpand,
  onRetry,
  onRemove,
}: JobsTableRowProps): JSX.Element {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <tr
      className="border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-surface-hover)]"
      data-testid={`jobs-row-${job.id}`}
    >
      <td className="px-4 py-3 font-mono text-xs text-[var(--color-foreground)]">{job.id}</td>
      <td className="px-4 py-3 text-[var(--color-foreground)]">{job.name}</td>
      <td className="px-4 py-3 text-[var(--color-muted-foreground)]">{job.attemptsMade}</td>
      <JobErrorCell
        jobId={job.id}
        failedReason={job.failedReason}
        isExpanded={isExpanded}
        onToggleExpand={onToggleExpand}
      />
      <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
        {formatTimestamp(job.timestamp, locale)}
      </td>
      <td className="px-4 py-3 text-right">
        <button
          type="button"
          onClick={() => onRetry(job.id)}
          disabled={retryDisabled}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-transparent px-4 py-1.5 text-compact font-semibold text-[var(--color-brand-accent)] transition-colors hover:bg-[var(--color-success)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t("jobs.retryAria", { id: job.id })}
        >
          {isRetrying ? t("jobs.retrying") : common("actions.retry")}
        </button>
        <button
          type="button"
          onClick={() => onRemove(job.id)}
          disabled={removeDisabled}
          className="ml-2 btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-destructive)] px-3 py-1.5 text-compact font-semibold text-[var(--color-destructive)] disabled:opacity-50"
          aria-label={t("jobs.removeAria", { id: job.id })}
        >
          {isRemoving ? t("jobs.removing") : common("actions.remove")}
        </button>
      </td>
    </tr>
  );
}
