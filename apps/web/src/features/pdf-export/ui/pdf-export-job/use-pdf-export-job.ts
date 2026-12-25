import { useMutation, useQuery } from "@tanstack/react-query";
import { MS_PER_SECOND, type PeriodStatus } from "@weeklyreport/shared";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { type JobOutcome, readJobOutcome } from "./pdf-export-job-outcome";
import {
  type ActivePdfExportJob,
  readStoredActiveJob,
  removeStoredActiveJob,
  storeActiveJob,
} from "./pdf-export-job-storage";

const STATUS_POLL_INTERVAL_MS = 2 * MS_PER_SECOND;
export function pdfExportRefetchInterval(status: string | undefined): number | false {
  return status === "completed" || status === "failed" || status === "recovery_required"
    ? false
    : STATUS_POLL_INTERVAL_MS;
}

// Used as a useReducer reducer: React always passes the current state first.
const replaceState = <T>(_current: T | null, next: T | null): T | null => next;

interface RecoveryNotice {
  readonly reportId: string;
}

interface FallbackLink {
  readonly reportId: string;
  readonly locale: AppLocale;
  readonly url: string;
}

// Held so the fallback link stays visible after jobId is cleared; keyed by
// reportId and locale so switching reports or UI language never offers an
// artifact rendered for another report or language.
function useLocaleScopedFallback(reportId: string, locale: AppLocale) {
  const [fallback, setFallback] = useReducer(replaceState<FallbackLink>, null);
  useEffect(() => {
    setFallback(null);
  }, [locale]);
  const fallbackUrl =
    fallback?.reportId === reportId && fallback.locale === locale ? fallback.url : null;
  return { fallbackUrl, setFallback };
}

interface UsePdfExportJobArgs {
  readonly reportId: string;
  readonly periodStatus: PeriodStatus;
}

interface UsePdfExportJobResult {
  readonly isExportable: boolean;
  readonly isGenerating: boolean;
  readonly disabled: boolean;
  readonly fallbackUrl: string | null;
  readonly recoveryRequired: boolean;
  readonly handleExport: () => void;
}

interface ExportJobState {
  readonly jobId: string | null;
  readonly activeJobLocale: AppLocale | null;
  readonly setActiveJob: (next: ActivePdfExportJob | null) => void;
  readonly fallbackUrl: string | null;
  readonly setFallback: (next: FallbackLink | null) => void;
  readonly recoveryRequired: boolean;
  readonly setRecoveryNotice: (next: RecoveryNotice | null) => void;
}

function useExportJobState(reportId: string, locale: AppLocale): ExportJobState {
  const [activeJob, setActiveJob] = useReducer(replaceState<ActivePdfExportJob>, null);
  const jobId = activeJob?.reportId === reportId ? activeJob.jobId : null;
  const activeJobLocale = activeJob?.reportId === reportId ? activeJob.locale : null;
  const { fallbackUrl, setFallback } = useLocaleScopedFallback(reportId, locale);
  // Same reportId keying as the fallback link: a report switch hides the
  // quarantine notice instead of leaking it onto another report.
  const [recoveryNotice, setRecoveryNotice] = useReducer(replaceState<RecoveryNotice>, null);
  const recoveryRequired = recoveryNotice?.reportId === reportId;
  return {
    jobId,
    activeJobLocale,
    setActiveJob,
    fallbackUrl,
    setFallback,
    recoveryRequired,
    setRecoveryNotice,
  };
}

function useObservedJobStatus(jobId: string | null) {
  const statusQ = useJobStatusPoll(jobId);
  // Poll failures still flow through the error-policy seam: logged once per
  // error transition, no toast — the busy control is the user signal while a
  // transient failure keeps polling.
  useQueryErrorHandler(statusQ, {
    component: "ExportPdfButton",
    event: "pdfExport.status.load_failed",
    procedure: "pdfExport.status",
  });
  return statusQ;
}

type SettlementTarget = Pick<
  ExportJobState,
  "activeJobLocale" | "setActiveJob" | "setFallback" | "setRecoveryNotice"
> & {
  readonly reportId: string;
  readonly readyMessage: string;
};

function settleJobOutcome(outcome: JobOutcome, target: SettlementTarget): void {
  const { reportId, activeJobLocale, setFallback } = target;
  if (outcome.kind === "failed") {
    toast.error(outcome.message);
  } else if (outcome.kind === "recovery_required") {
    target.setRecoveryNotice({ reportId });
  } else {
    deliverArtifact(
      outcome.artifactUrl,
      (url) => {
        // Without a known language the link could offer a PDF in the other one.
        if (activeJobLocale !== null) setFallback({ reportId, locale: activeJobLocale, url });
      },
      target.readyMessage,
    );
  }
  removeStoredActiveJob(reportId);
  target.setActiveJob(null);
}

interface SettlementContext {
  readonly reportId: string;
  readonly state: ExportJobState;
  readonly t: AppTranslator<"site">;
  readonly locale: AppLocale;
}

// One-shot guard: delivery fires exactly once per completed jobId regardless
// of how many times tanstack-query re-runs the effect.
function useRestoredJobGuard(reportId: string, setActiveJob: ExportJobState["setActiveJob"]) {
  const lastDownloadedJobIdRef = useRef<string | null>(null);
  useEffect(() => {
    // A report switch owns a fresh artifact surface: reset the one-shot
    // delivery guard and restore this report's stored job. The fallback link is
    // derived from reportId, so the previous report's link cannot leak.
    lastDownloadedJobIdRef.current = null;
    setActiveJob(readStoredActiveJob(reportId));
  }, [reportId, setActiveJob]);
  return lastDownloadedJobIdRef;
}

function useOutcomeSettler(reportId: string, state: ExportJobState, t: AppTranslator<"site">) {
  const { activeJobLocale, setActiveJob, setFallback, setRecoveryNotice } = state;
  return useCallback(
    (outcome: JobOutcome) => {
      settleJobOutcome(outcome, {
        reportId,
        activeJobLocale,
        setActiveJob,
        setFallback,
        setRecoveryNotice,
        readyMessage: t("pdf.ready"),
      });
    },
    [reportId, activeJobLocale, setActiveJob, setFallback, setRecoveryNotice, t],
  );
}

function useJobSettlement(
  statusQ: ReturnType<typeof useJobStatusPoll>,
  { reportId, state, t, locale }: SettlementContext,
): void {
  const { jobId, setActiveJob } = state;
  const lastDownloadedJobIdRef = useRestoredJobGuard(reportId, setActiveJob);
  const settle = useOutcomeSettler(reportId, state, t);

  useEffect(() => {
    if (jobId === null) return;
    const outcome = readJobOutcome(statusQ.error, statusQ.data, { t, locale });
    if (outcome === null) return;
    if (outcome.kind === "completed") {
      if (lastDownloadedJobIdRef.current === outcome.jobId) return;
      lastDownloadedJobIdRef.current = outcome.jobId;
    }
    settle(outcome);
  }, [statusQ.data, statusQ.error, jobId, settle, t, locale, lastDownloadedJobIdRef]);
}

interface ExportRequest {
  readonly reportId: string;
  readonly locale: AppLocale;
  readonly state: ExportJobState;
  readonly startFailedMessage: string;
}

function exportStartHandlers({ reportId, locale, state, startFailedMessage }: ExportRequest) {
  return exportRequestHandlers((nextJobId) => {
    state.setRecoveryNotice(null);
    state.setFallback(null);
    storeActiveJob(reportId, nextJobId, locale);
    state.setActiveJob({ reportId, jobId: nextJobId, locale });
  }, startFailedMessage);
}

export function usePdfExportJob({
  reportId,
  periodStatus,
}: UsePdfExportJobArgs): UsePdfExportJobResult {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const state = useExportJobState(reportId, locale);
  const requestMut = useMutation(trpc.pdfExport.request.mutationOptions());
  const statusQ = useObservedJobStatus(state.jobId);
  useJobSettlement(statusQ, { reportId, state, t, locale });

  const isExportable = periodStatus === "published";
  const isGenerating = requestMut.isPending || state.jobId !== null;
  const disabled = !isExportable || isGenerating;

  function handleExport() {
    if (disabled) return;
    const startFailedMessage = t("pdf.startFailed");
    requestMut.mutate(
      { reportId, locale },
      exportStartHandlers({ reportId, locale, state, startFailedMessage }),
    );
  }

  const { fallbackUrl, recoveryRequired } = state;
  return { isExportable, isGenerating, disabled, fallbackUrl, recoveryRequired, handleExport };
}

function exportRequestHandlers(onStarted: (jobId: string) => void, startFailedMessage: string) {
  return {
    onSuccess: (job: { jobId: string }) => {
      onStarted(job.jobId);
    },
    onError: (err: unknown) => {
      toast.error(mutationErrorMessage(err, startFailedMessage));
    },
  };
}

// Poll until a terminal result; missing data is still a pending observation.
function useJobStatusPoll(jobId: string | null) {
  const trpc = useTRPC();
  return useQuery(
    trpc.pdfExport.status.queryOptions(
      { jobId: jobId ?? "" },
      {
        enabled: jobId !== null,
        refetchInterval: (q) => pdfExportRefetchInterval(q.state.data?.status),
      },
    ),
  );
}

function deliverArtifact(
  artifactUrl: string,
  setFallbackUrl: (url: string) => void,
  readyMessage: string,
): void {
  const download = document.createElement("a");
  download.href = artifactUrl;
  download.download = "";
  document.body.append(download);
  try {
    download.click();
  } finally {
    download.remove();
  }
  setFallbackUrl(artifactUrl);
  toast.success(readyMessage);
}
