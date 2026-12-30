"use client";

import { type FailedJob, formatOrganizationMomentWithYear } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown, RotateCw, Trash2 } from "lucide-react";
import { type JSX, useId, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { JobDetails } from "../jobs/job-details";

// The guard stays here: a queued-but-unstamped job carries 0, which the
// organization formatter would show as the epoch rather than "no timestamp".
export function formatFailedJobTime(ms: number, locale: AppLocale, timeZone: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  return formatOrganizationMomentWithYear(new Date(ms), timeZone, { locale });
}

interface JobsTableRowProps {
  readonly job: FailedJob;
  readonly timeZone: string;
  readonly isRetrying: boolean;
  readonly retryDisabled: boolean;
  readonly isRemoving: boolean;
  readonly removeDisabled: boolean;
  readonly onRetry: (job: FailedJob) => void;
  readonly onRemove: (job: FailedJob) => void;
}

interface JobActionsProps extends Omit<JobsTableRowProps, "timeZone"> {
  readonly time: string;
}

function RetryButton({ job, time, isRetrying, retryDisabled, onRetry }: JobActionsProps) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="max-sm:size-(--touch-target-min) max-sm:p-0"
      aria-label={isRetrying ? t("jobs.retrying") : t("jobs.retryAria", { time })}
      onClick={() => {
        onRetry(job);
      }}
      busy={isRetrying}
      disabled={!isRetrying && retryDisabled}
    >
      {!isRetrying && <RotateCw aria-hidden="true" className="size-4 sm:hidden" />}
      <span className="max-sm:hidden">{common("actions.retry")}</span>
    </Button>
  );
}

function RemoveButton({ job, time, isRemoving, removeDisabled, onRemove }: JobActionsProps) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="sm"
      className="max-sm:size-(--touch-target-min) max-sm:p-0"
      aria-label={isRemoving ? t("jobs.removing") : t("jobs.removeAria", { time })}
      onClick={() => {
        onRemove(job);
      }}
      busy={isRemoving}
      disabled={!isRemoving && removeDisabled}
    >
      {!isRemoving && <Trash2 aria-hidden="true" className="size-4 sm:hidden" />}
      <span className="max-sm:hidden">{common("actions.delete")}</span>
    </Button>
  );
}

interface DetailsToggleProps {
  readonly time: string;
  readonly open: boolean;
  readonly detailId: string;
  readonly onToggle: () => void;
}

function DetailsToggle({ time, open, detailId, onToggle }: DetailsToggleProps) {
  const t = useTranslations("adminOps");
  return (
    <Button
      type="button"
      variant="bare"
      aria-expanded={open}
      aria-controls={detailId}
      aria-label={open ? t("jobs.hideDetailsAria", { time }) : t("jobs.showDetailsAria", { time })}
      onClick={onToggle}
      className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] max-sm:size-(--touch-target-min) max-sm:min-h-0 max-sm:justify-center max-sm:p-0 md:min-h-8"
    >
      <span className="max-sm:hidden">{t("jobs.detailsButton")}</span>
      <ChevronDown aria-hidden="true" className={`size-3.5 ${open ? "rotate-180" : ""}`} />
    </Button>
  );
}

function DetailsRow({
  job,
  time,
  detailId,
}: {
  readonly job: FailedJob;
  readonly time: string;
  readonly detailId: string;
}) {
  const t = useTranslations("adminOps");
  return (
    <TableRow className="bg-[var(--color-card)] max-sm:block">
      <TableCell colSpan={5} className="px-4 py-3 max-sm:block max-sm:p-1">
        <div id={detailId} role="region" aria-label={t("jobs.detailsRegionAria")}>
          <JobDetails job={job} time={time} />
        </div>
      </TableCell>
    </TableRow>
  );
}

function SummaryCells({ job, time }: { readonly job: FailedJob; readonly time: string }) {
  const t = useTranslations("adminOps");
  return (
    <>
      <TableCell className="text-[var(--color-muted-foreground)]">
        <span aria-hidden="true" className="sm:hidden">
          {t("jobs.colAttempts")}:{" "}
        </span>
        {job.attemptsMade}
      </TableCell>
      {/* The raw reason is in the details; the row says it in the reader's language. */}
      <TableCell className="text-compact text-[var(--color-foreground)]">
        {t("jobs.failedSummary")}
      </TableCell>
      <TableCell className="text-[var(--color-muted-foreground)]">{time}</TableCell>
    </>
  );
}

export function JobsTableRow(props: JobsTableRowProps): JSX.Element {
  const { job } = props;
  const locale = useAppLocale();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailId = useId();
  const time = formatFailedJobTime(job.timestamp, locale, props.timeZone);
  const toggle = () => {
    setDetailsOpen((current) => !current);
  };
  return (
    <>
      <TableRow
        className="hover:bg-[var(--color-surface-hover)] max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto_auto] max-sm:items-center max-sm:gap-x-1 max-sm:min-h-14 max-sm:px-1 max-sm:py-px max-sm:[&>td]:p-0 max-sm:[&>td]:text-xs max-sm:[&>td]:leading-tight"
        data-testid={`jobs-row-${job.id}`}
      >
        <SummaryCells job={job} time={time} />
        <TableCell className="pr-2 text-right max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1">
          <div className="flex justify-end gap-2 whitespace-nowrap max-sm:gap-1">
            <RetryButton {...props} time={time} />
            <RemoveButton {...props} time={time} />
          </div>
        </TableCell>
        <TableCell className="pl-2 text-right max-sm:col-start-3 max-sm:row-span-3 max-sm:row-start-1">
          <DetailsToggle time={time} open={detailsOpen} detailId={detailId} onToggle={toggle} />
        </TableCell>
      </TableRow>
      {detailsOpen ? <DetailsRow job={job} time={time} detailId={detailId} /> : null}
    </>
  );
}
