"use client";

import type { PdfRecoveryJob } from "@weeklyreport/shared";
import { formatOrganizationMomentWithYear } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown, Copy } from "lucide-react";
import Link from "next/link";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../shared/lib/format/format-date";
import { copyToClipboard } from "../../../shared/lib/runtime/clipboard";
import { CopyValueButton } from "../../../shared/ui/row-actions/copy-value-button";
import { DetailField } from "../../../shared/ui/row-actions/detail-field";

function toMoment(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/** The report as people call it: its week and dates. */
export function periodLabel(job: PdfRecoveryJob, locale: "en" | "ru"): string {
  return joinPeriodLabel(
    formatWeekLabel(job.reportPeriodStart, locale),
    formatPeriodRangeWithYear(job.reportPeriodStart, job.reportPeriodEnd, locale),
    locale,
  );
}

function copyStatusMessage(result: "idle" | "success" | "error", t: AppTranslator<"site">): string {
  if (result === "success") return t("pdf.copied");
  if (result === "error") return t("pdf.copyFailed");
  return "";
}

function serializeRecoveryJob(job: PdfRecoveryJob): string {
  const createdAt = toMoment(job.createdAt).toISOString();
  return JSON.stringify(
    {
      jobId: job.jobId,
      reportId: job.reportId,
      generation: job.generation,
      requestedBy: job.requestedBy,
      status: job.status,
      createdAt,
    },
    null,
    2,
  );
}

function PdfRecoveryDetails({
  job,
  timeZone,
}: {
  readonly job: PdfRecoveryJob;
  readonly timeZone: string;
}): JSX.Element {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const [copyResult, setCopyResult] = useState<"idle" | "success" | "error">("idle");

  async function copyDetails(): Promise<void> {
    const copied = await copyToClipboard(serializeRecoveryJob(job));
    setCopyResult(copied ? "success" : "error");
  }

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("pdf.safeDetails")}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("pdf.copyDetailsAria")}
            onClick={() => void copyDetails()}
          >
            <Copy aria-hidden="true" className="size-3.5" />
            {t("pdf.copy")}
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
        <DetailField
          label={t("pdf.detailJobId")}
          value={job.jobId}
          action={
            <CopyValueButton
              value={job.jobId}
              ariaLabel={t("pdf.copyJobIdAria", { value: job.jobId })}
              copiedAriaLabel={t("pdf.jobIdCopiedAria", { value: job.jobId })}
              copyLabel={t("pdf.copy")}
              copiedLabel={t("pdf.copied")}
              failedMessage={t("pdf.copyFailed")}
            />
          }
        />
        <DetailField label={t("pdf.detailReportId")} value={job.reportId} />
        <DetailField label={t("pdf.detailRequestedBy")} value={job.requestedBy} />
        <DetailField label={t("pdf.detailGeneration")} value={String(job.generation)} />
        <DetailField
          label={t("pdf.detailCreated")}
          value={`${formatOrganizationMomentWithYear(toMoment(job.createdAt), timeZone, locale)} (${toMoment(job.createdAt).toISOString()})`}
        />
      </dl>
    </div>
  );
}

function PdfRecoveryActions({
  job,
  period,
  created,
  expanded,
  detailId,
  retryingId,
  retryPending,
  onRetry,
  onToggle,
}: {
  readonly job: PdfRecoveryJob;
  readonly period: string;
  readonly created: string;
  readonly expanded: boolean;
  readonly detailId: string;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly onRetry: (job: PdfRecoveryJob) => void;
  readonly onToggle: () => void;
}): JSX.Element {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  const isRetrying = retryingId === job.jobId && retryPending;
  return (
    <TableCell className="text-right">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onRetry(job);
          }}
          busy={isRetrying}
          disabled={retryPending && retryingId !== job.jobId}
          aria-label={isRetrying ? undefined : t("pdf.retryAria", { period, time: created })}
        >
          {isRetrying ? t("pdf.retrying") : tCommon("actions.retry")}
        </Button>
        <Button
          type="button"
          variant="bare"
          aria-expanded={expanded}
          aria-controls={detailId}
          aria-label={expanded ? t("pdf.hideDetailsAria") : t("pdf.showDetailsAria")}
          onClick={onToggle}
          className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] md:min-h-8"
        >
          {t("pdf.detailsButton")}
          <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
        </Button>
      </div>
    </TableCell>
  );
}

export function PdfRecoveryRow({
  job,
  timeZone,
  retryingId,
  retryPending,
  onRetry,
}: {
  readonly job: PdfRecoveryJob;
  readonly timeZone: string;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly onRetry: (job: PdfRecoveryJob) => void;
}): JSX.Element {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const period = periodLabel(job, locale);
  const created = formatOrganizationMomentWithYear(toMoment(job.createdAt), timeZone, locale);
  const statusLabel =
    job.status === "failed" ? t("pdf.statusFailed") : t("pdf.statusRecoveryRequired");

  return (
    <>
      <TableRow
        className="hover:bg-[var(--color-surface-hover)]"
        data-testid={`pdf-recovery-row-${job.jobId}`}
      >
        <TableCell>
          <Link
            href={`/reports/${encodeURIComponent(job.reportId)}`}
            className="font-semibold text-[var(--color-brand-accent)] underline underline-offset-2 hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {period}
          </Link>
          <div className="mt-1 text-compact text-[var(--color-muted-foreground)]">
            {job.requesterName.trim() || t("pdf.unknownRequester")} · {created}
          </div>
        </TableCell>
        <TableCell className="text-[var(--color-muted-foreground)]">{statusLabel}</TableCell>
        <PdfRecoveryActions
          job={job}
          period={period}
          created={created}
          expanded={expanded}
          detailId={detailId}
          retryingId={retryingId}
          retryPending={retryPending}
          onRetry={onRetry}
          onToggle={() => {
            setExpanded((current) => !current);
          }}
        />
      </TableRow>
      {expanded ? (
        <TableRow className="bg-[var(--color-card)]">
          <TableCell colSpan={3} className="px-4 py-3">
            <div id={detailId} role="region" aria-label={t("pdf.detailsRegionAria", { period })}>
              <PdfRecoveryDetails job={job} timeZone={timeZone} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
