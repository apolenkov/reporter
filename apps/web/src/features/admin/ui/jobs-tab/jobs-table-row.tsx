"use client";

import type { FailedJob } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown, Copy } from "lucide-react";
import { type JSX, useId, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatDateTime } from "../../../../shared/lib/format/format-date";
import { copyToClipboard, truncate } from "../../model/action-log-format";

const MAX_ERROR_REASON_LENGTH = 80;

// The guard stays here: a queued-but-unstamped job carries 0, which
// `formatDateTime` would render as the epoch rather than as "no timestamp".
export function formatFailedJobTime(ms: number, locale: AppLocale): string {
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
  readonly onRetry: (job: FailedJob) => void;
  readonly onRemove: (job: FailedJob) => void;
}

// Long failure reasons collapse to one truncated line; the toggle appears only
// when truncation actually dropped something.
function JobErrorCell({
  failedReason,
  isExpanded,
  onToggleExpand,
}: {
  readonly failedReason: string;
  readonly isExpanded: boolean;
  readonly onToggleExpand: () => void;
}) {
  const t = useTranslations("adminOps");
  const reason = failedReason;
  const truncated = truncate(reason, MAX_ERROR_REASON_LENGTH);
  const canExpand = reason !== truncated;

  return (
    <TableCell className="text-[var(--color-foreground)]">
      <div
        className={
          isExpanded ? "whitespace-pre-wrap break-words text-compact" : "truncate text-compact"
        }
      >
        {isExpanded ? reason : truncated}
      </div>
      {canExpand && (
        <Button
          variant="bare"
          type="button"
          onClick={onToggleExpand}
          className="mt-1 text-compact font-semibold text-[var(--color-brand-accent)] hover:underline"
          aria-expanded={isExpanded}
        >
          {isExpanded ? t("jobs.collapse") : t("jobs.expand")}
        </Button>
      )}
    </TableCell>
  );
}

function copyStatusMessage(
  result: "idle" | "success" | "error",
  t: AppTranslator<"adminOps">,
): string {
  if (result === "success") return t("jobs.copied");
  if (result === "error") return t("jobs.copyFailed");
  return "";
}

function serializeFailedJob(job: FailedJob): string {
  return JSON.stringify(
    {
      id: job.id,
      name: job.name,
      failedReason: job.failedReason,
      stacktrace: job.stacktrace,
      attemptsMade: job.attemptsMade,
      timestamp: job.timestamp,
    },
    null,
    2,
  );
}

function DetailField({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs text-[var(--color-foreground)]">{value}</dd>
    </div>
  );
}

function JobDetails({ job }: { readonly job: FailedJob }): JSX.Element {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const [copyResult, setCopyResult] = useState<"idle" | "success" | "error">("idle");

  async function copyDetails(): Promise<void> {
    const copied = await copyToClipboard(serializeFailedJob(job));
    setCopyResult(copied ? "success" : "error");
  }

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("jobs.safeDetails")}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("jobs.copyDetailsAria")}
            onClick={() => void copyDetails()}
          >
            <Copy aria-hidden="true" className="size-3.5" />
            {t("jobs.copy")}
          </Button>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="min-w-20 text-compact text-[var(--color-muted-foreground)]"
          >
            {copyStatusMessage(copyResult, t)}
          </span>
        </div>
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <DetailField label={t("jobs.detailId")} value={job.id} />
        <DetailField label={t("jobs.detailName")} value={job.name} />
        <DetailField label={t("jobs.detailAttempts")} value={String(job.attemptsMade)} />
        <DetailField
          label={t("jobs.detailTime")}
          value={`${formatFailedJobTime(job.timestamp, locale)} (${String(job.timestamp)})`}
        />
        <DetailField label={t("jobs.detailError")} value={job.failedReason} />
        <DetailField
          label={t("jobs.detailStacktrace")}
          value={job.stacktrace.length > 0 ? job.stacktrace.join("\n") : "—"}
        />
      </dl>
    </div>
  );
}

function JobActions({
  job,
  time,
  isRetrying,
  retryDisabled,
  isRemoving,
  removeDisabled,
  onRetry,
  onRemove,
}: {
  readonly job: FailedJob;
  readonly time: string;
  readonly isRetrying: boolean;
  readonly retryDisabled: boolean;
  readonly isRemoving: boolean;
  readonly removeDisabled: boolean;
  readonly onRetry: (job: FailedJob) => void;
  readonly onRemove: (job: FailedJob) => void;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={isRetrying ? undefined : t("jobs.retryAria", { time })}
        onClick={() => onRetry(job)}
        busy={isRetrying}
        disabled={!isRetrying && retryDisabled}
      >
        {isRetrying ? t("jobs.retrying") : common("actions.retry")}
      </Button>
      <Button
        type="button"
        variant="destructive-outline"
        size="sm"
        className="ml-2"
        aria-label={isRemoving ? undefined : t("jobs.removeAria", { time })}
        onClick={() => onRemove(job)}
        busy={isRemoving}
        disabled={!isRemoving && removeDisabled}
      >
        {isRemoving ? t("jobs.removing") : common("actions.remove")}
      </Button>
    </>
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
  const locale = useAppLocale();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailId = useId();
  const time = formatFailedJobTime(job.timestamp, locale);
  return (
    <>
      <TableRow
        className="hover:bg-[var(--color-surface-hover)]"
        data-testid={`jobs-row-${job.id}`}
      >
        <TableCell className="text-[var(--color-muted-foreground)]">{job.attemptsMade}</TableCell>
        <JobErrorCell
          failedReason={job.failedReason}
          isExpanded={isExpanded}
          onToggleExpand={() => onToggleExpand(job.id)}
        />
        <TableCell className="text-[var(--color-muted-foreground)]">{time}</TableCell>
        <TableCell className="text-right">
          <JobActions
            job={job}
            time={time}
            isRetrying={isRetrying}
            retryDisabled={retryDisabled}
            isRemoving={isRemoving}
            removeDisabled={removeDisabled}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        </TableCell>
        <TableCell className="text-right">
          <Button
            type="button"
            variant="bare"
            aria-expanded={detailsOpen}
            aria-controls={detailId}
            aria-label={
              detailsOpen
                ? t("jobs.hideDetailsAria", { time })
                : t("jobs.showDetailsAria", { time })
            }
            onClick={() => setDetailsOpen((current) => !current)}
            className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] md:min-h-8"
          >
            {t("jobs.detailsButton")}
            <ChevronDown
              aria-hidden="true"
              className={`size-3.5 ${detailsOpen ? "rotate-180" : ""}`}
            />
          </Button>
        </TableCell>
      </TableRow>
      {detailsOpen ? (
        <TableRow className="bg-[var(--color-card)]">
          <TableCell colSpan={5} className="px-4 py-3">
            <div id={detailId} role="region" aria-label={t("jobs.detailsRegionAria")}>
              <JobDetails job={job} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
