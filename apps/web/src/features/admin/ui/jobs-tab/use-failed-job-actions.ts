"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { type FailedJob, PDF_EXPORT_QUEUE_NAME, type QueueName } from "@weeklyreport/shared";
import { useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { truncate } from "../../model/action-log-format";
import { formatFailedJobTime } from "../jobs-table-row/jobs-table-row";

const MAX_TOAST_ERROR_LENGTH = 80;

interface JobToastFields extends Record<string, string> {
  readonly name: string;
  readonly time: string;
  readonly error: string;
}

export function jobToastFields(
  job: FailedJob,
  locale: AppLocale,
  timeZone: string,
): JobToastFields {
  return {
    name: job.name,
    time: formatFailedJobTime(job.timestamp, locale, timeZone),
    error: truncate(job.failedReason, MAX_TOAST_ERROR_LENGTH),
  };
}

interface JobToast {
  readonly tone: "success" | "info";
  readonly message: string;
}

function retryToast(
  result: { readonly retried: boolean; readonly removed?: boolean; readonly reason?: string },
  fields: JobToastFields,
  t: AppTranslator<"adminOps">,
): JobToast {
  if (result.removed) {
    return {
      tone: "info",
      message: result.reason
        ? t("jobs.toastRemovedWithReason", { ...fields, reason: result.reason })
        : t("jobs.toastRemoved", fields),
    };
  }
  if (result.retried) return { tone: "success", message: t("jobs.toastQueued", fields) };
  // The job no longer exists (e.g. pruned by removeOnFail or already retried
  // elsewhere). Surface as a soft warning, not an error.
  return { tone: "info", message: t("jobs.toastMissing", fields) };
}

function showJobToast({ tone, message }: JobToast): void {
  if (tone === "success") toast.success(message);
  else toast.info(message);
}

function refreshFailedJobs(qc: QueryClient, trpc: TRPCProxy, queue: QueueName): void {
  void Promise.all([
    qc.invalidateQueries(trpc.admin.jobs.listFailed.infiniteQueryFilter({ queue })),
    qc.invalidateQueries(trpc.admin.dlqCount.pathFilter()),
    ...(queue === PDF_EXPORT_QUEUE_NAME
      ? [qc.invalidateQueries(trpc.admin.jobs.listPdfRecovery.pathFilter())]
      : []),
  ]).catch(() => undefined);
}

interface RetryFailedJob {
  readonly retryingId: string | null;
  readonly isPending: boolean;
  readonly retry: (job: FailedJob) => void;
}

interface RemoveFailedJob {
  readonly removingId: string | null;
  readonly isPending: boolean;
  readonly remove: (queue: QueueName, job: FailedJob) => void;
}

function useJobActionContext() {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  return { t, locale, trpc, qc };
}

// Retry of a single failed job plus the id currently in flight, so the row
// that was clicked is the only one showing a spinner.
export function useRetryFailedJob(queue: QueueName, timeZone: string): RetryFailedJob {
  const { t, locale, trpc, qc } = useJobActionContext();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const retryMut = useMutation(trpc.admin.jobs.retryFailed.mutationOptions());

  const retry = (job: FailedJob) => {
    setRetryingId(job.id);
    retryMut.mutate(
      { queue, jobId: job.id },
      {
        onSuccess: (result, variables) => {
          showJobToast(retryToast(result, jobToastFields(job, locale, timeZone), t));
          refreshFailedJobs(qc, trpc, variables.queue);
          setRetryingId(null);
        },
        onError: (err) => {
          toast.error(formatClientErrorMessage(t("jobs.toastRetryFailed"), err, locale));
          setRetryingId(null);
        },
      },
    );
  };
  return { retryingId, isPending: retryMut.isPending, retry };
}

function removeToast(
  result: { readonly removed: boolean },
  fields: JobToastFields,
  t: AppTranslator<"adminOps">,
): JobToast {
  return result.removed
    ? { tone: "success", message: t("jobs.toastRemoved", fields) }
    : { tone: "info", message: t("jobs.toastMissing", fields) };
}

export function useRemoveFailedJob(onSuccess: () => void, timeZone: string): RemoveFailedJob {
  const { t, locale, trpc, qc } = useJobActionContext();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const removeMut = useMutation(trpc.admin.jobs.removeFailed.mutationOptions());

  const remove = (queue: QueueName, job: FailedJob) => {
    setRemovingId(job.id);
    removeMut.mutate(
      { queue, jobId: job.id },
      {
        onSuccess: (result, variables) => {
          showJobToast(removeToast(result, jobToastFields(job, locale, timeZone), t));
          refreshFailedJobs(qc, trpc, variables.queue);
          setRemovingId(null);
          onSuccess();
        },
        onError: (err) => {
          toast.error(formatClientErrorMessage(t("jobs.toastRemoveFailed"), err, locale));
          setRemovingId(null);
        },
      },
    );
  };
  return { removingId, isPending: removeMut.isPending, remove };
}
