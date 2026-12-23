"use client";

import type { PdfRecoveryJob } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown, Copy } from "lucide-react";
import Link from "next/link";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  formatDateTime,
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../shared/lib/format/format-date";

function periodLabel(job: PdfRecoveryJob, locale: "en" | "ru"): string {
  return joinPeriodLabel(
    formatWeekLabel(job.reportPeriodStart, locale),
    formatPeriodRangeWithYear(job.reportPeriodStart, job.reportPeriodEnd, locale),
    locale,
  );
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    const clipboard =
      typeof navigator === "undefined"
        ? undefined
        : (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
    if (clipboard) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallthrough */
  }
  return false;
}

function copyStatusMessage(result: "idle" | "success" | "error", t: AppTranslator<"site">): string {
  if (result === "success") return t("pdf.copied");
  if (result === "error") return t("pdf.copyFailed");
  return "";
}

function serializeRecoveryJob(job: PdfRecoveryJob): string {
  const createdAt = job.createdAt instanceof Date ? job.createdAt.toISOString() : job.createdAt;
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

function DetailField({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs text-[var(--color-foreground)]">{value}</dd>
    </div>
  );
}

function PdfRecoveryDetails({ job }: { readonly job: PdfRecoveryJob }): JSX.Element {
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
        <DetailField label={t("pdf.detailJobId")} value={job.jobId} />
        <DetailField label={t("pdf.detailReportId")} value={job.reportId} />
        <DetailField label={t("pdf.detailRequestedBy")} value={job.requestedBy} />
        <DetailField label={t("pdf.detailGeneration")} value={String(job.generation)} />
        <DetailField
          label={t("pdf.detailCreated")}
          value={`${formatDateTime(job.createdAt, locale)} (${String(job.createdAt)})`}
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
          onClick={() => onRetry(job)}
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
  retryingId,
  retryPending,
  onRetry,
}: {
  readonly job: PdfRecoveryJob;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly onRetry: (job: PdfRecoveryJob) => void;
}): JSX.Element {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const period = periodLabel(job, locale);
  const created = formatDateTime(job.createdAt, locale);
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
          onToggle={() => setExpanded((current) => !current)}
        />
      </TableRow>
      {expanded ? (
        <TableRow className="bg-[var(--color-card)]">
          <TableCell colSpan={3} className="px-4 py-3">
            <div id={detailId} role="region" aria-label={t("pdf.detailsRegionAria", { period })}>
              <PdfRecoveryDetails job={job} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
