"use client";

import type { FailedJob } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Copy } from "lucide-react";
import { type JSX, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { CopyValueButton } from "../../../../shared/ui/row-actions/copy-value-button";
import { DetailField } from "../../../../shared/ui/row-actions/detail-field";
import { copyToClipboard } from "../../model/action-log-format";

type CopyResult = "idle" | "success" | "error";

function copyStatusMessage(result: CopyResult, t: AppTranslator<"adminOps">): string {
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

function CopyButton({ onCopy }: { readonly onCopy: () => void }) {
  const t = useTranslations("adminOps");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={t("jobs.copyDetailsAria")}
      onClick={onCopy}
    >
      <Copy aria-hidden="true" className="size-3.5" />
      {t("jobs.copy")}
    </Button>
  );
}

function CopyDetailsControl({ job }: { readonly job: FailedJob }) {
  const t = useTranslations("adminOps");
  const [copyResult, setCopyResult] = useState<CopyResult>("idle");

  async function copyDetails(): Promise<void> {
    const copied = await copyToClipboard(serializeFailedJob(job));
    setCopyResult(copied ? "success" : "error");
  }
  const onCopy = () => void copyDetails();

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <CopyButton onCopy={onCopy} />
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="min-w-20 text-compact text-[var(--color-muted-foreground)]"
      >
        {copyStatusMessage(copyResult, t)}
      </span>
    </div>
  );
}

function ErrorDetail({ reason }: { readonly reason: string }) {
  const t = useTranslations("adminOps");
  return (
    <DetailField
      label={t("jobs.detailError")}
      value={reason}
      action={
        <CopyValueButton
          value={reason}
          ariaLabel={t("jobs.copyErrorAria")}
          copiedAriaLabel={t("jobs.errorCopiedAria")}
          copyLabel={t("jobs.copy")}
          copiedLabel={t("jobs.copied")}
          failedMessage={t("jobs.copyFailed")}
        />
      }
    />
  );
}

interface JobDetailsProps {
  readonly job: FailedJob;
  /** The failure moment as the row shows it. */
  readonly time: string;
}

function JobFields({ job, time }: JobDetailsProps) {
  const t = useTranslations("adminOps");
  return (
    <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <DetailField label={t("jobs.detailId")} value={job.id} />
      <DetailField label={t("jobs.detailName")} value={job.name} />
      <DetailField label={t("jobs.detailAttempts")} value={String(job.attemptsMade)} />
      <DetailField label={t("jobs.detailTime")} value={`${time} (${String(job.timestamp)})`} />
      <ErrorDetail reason={job.failedReason} />
      <DetailField
        label={t("jobs.detailStacktrace")}
        value={job.stacktrace.length > 0 ? job.stacktrace.join("\n") : "—"}
      />
    </dl>
  );
}

export function JobDetails({ job, time }: JobDetailsProps): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("jobs.safeDetails")}
        </div>
        <CopyDetailsControl job={job} />
      </div>
      <JobFields job={job} time={time} />
    </div>
  );
}
