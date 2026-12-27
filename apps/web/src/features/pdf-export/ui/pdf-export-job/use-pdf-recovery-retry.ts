import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PDF_EXPORT_QUEUE_NAME,
  type PdfRecoveryJob,
  type PdfRecoveryRetryResult,
} from "@weeklyreport/shared";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { periodLabel } from "../pdf-recovery-row";

function refreshRecoveryList(qc: QueryClient, trpc: TRPCProxy, embedded: boolean): void {
  void Promise.all([
    qc.invalidateQueries(trpc.admin.jobs.listPdfRecovery.pathFilter()),
    ...(embedded
      ? [
          qc.invalidateQueries(
            trpc.admin.jobs.listFailed.infiniteQueryFilter({ queue: PDF_EXPORT_QUEUE_NAME }),
          ),
          qc.invalidateQueries(trpc.admin.dlqCount.pathFilter()),
        ]
      : []),
  ]).catch(() => undefined);
}

interface RetryReport {
  readonly period: string;
  readonly t: AppTranslator<"site">;
}

function reportRetryOutcome(
  outcome: PdfRecoveryRetryResult["outcome"],
  { period, t }: RetryReport,
): void {
  if (outcome === "retried") {
    toast.success(t("pdf.toastRetried", { period }));
  } else if (outcome === "already-advanced") {
    toast.info(t("pdf.toastAlreadyAdvanced", { period }));
  } else {
    toast.info(t("pdf.toastNotEligible", { period }));
  }
}

function useRetryMutation(
  jobs: readonly PdfRecoveryJob[],
  onSettled: () => void,
  embedded: boolean,
) {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation(
    trpc.admin.jobs.retryPdfRecovery.mutationOptions({
      // Named before the request: the row may have left the list by the answer.
      onMutate: ({ jobId }) => ({
        period: jobs.flatMap((job) => (job.jobId === jobId ? periodLabel(job, locale) : [])).join(),
      }),
      // TanStack onSuccess receives the variables before the context; the variables are unused here.
      onSuccess: (result, _input, { period }) => {
        reportRetryOutcome(result.outcome, { period, t });
      },
      onError: (err) => {
        toast.error(formatClientErrorMessage(t("pdf.toastRetryFailed"), err, locale));
      },
      onSettled: () => {
        onSettled();
        refreshRecoveryList(qc, trpc, embedded);
      },
    }),
  );
}

export interface PdfRecoveryRetry {
  readonly retryingId: string | null;
  readonly isPending: boolean;
  readonly retry: (job: PdfRecoveryJob) => void;
}

// The id in flight marks which row shows the spinner; the settle path always
// re-lists so idempotent retries cannot leave a stale row on screen.
export function useRetryPdfRecovery(
  jobs: readonly PdfRecoveryJob[],
  embedded: boolean,
): PdfRecoveryRetry {
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const retryMut = useRetryMutation(
    jobs,
    () => {
      inFlight.current = false;
      setRetryingId(null);
    },
    embedded,
  );
  return {
    retryingId,
    isPending: retryMut.isPending,
    retry: (job: PdfRecoveryJob) => {
      if (inFlight.current || retryMut.isPending) return;
      inFlight.current = true;
      setRetryingId(job.jobId);
      retryMut.mutate({
        jobId: job.jobId,
        expectedGeneration: job.generation,
      });
    },
  };
}
