import type { AppLocale } from "../../../../i18n/config";
import type { AppTranslator } from "../../../../i18n/provider";
import {
  formatClientErrorMessage,
  getClientErrorDetails,
} from "../../../../shared/lib/errors/client-error-reporting";

export interface RecoveryTarget {
  readonly reportId: string;
  readonly jobId: string;
  readonly expectedGeneration: number;
}

interface JobStatusData {
  readonly status: string;
  readonly jobId: string;
  readonly reportId: string;
  readonly generation: number;
  readonly artifactUrl?: string | null;
}

export type JobOutcome =
  | { readonly kind: "failed"; readonly message: string; readonly target?: RecoveryTarget }
  | { readonly kind: "recovery_required"; readonly target: RecoveryTarget }
  | {
      readonly kind: "completed";
      readonly jobId: string;
      readonly artifactUrl: string;
    };

interface OutcomeCopy {
  readonly t: AppTranslator<"site">;
  readonly locale: AppLocale;
}

function readStatusCheckFailure(error: unknown, { t, locale }: OutcomeCopy): JobOutcome | null {
  const errorDetails = getClientErrorDetails(error);
  if (!errorDetails.isDeterministicClientError) {
    return null;
  }
  return {
    kind: "failed",
    message: errorDetails.isInvalidLink
      ? t("pdf.statusUnavailable")
      : formatClientErrorMessage(t("pdf.statusCheckFailed"), error, locale),
  };
}

function readObservedStatus(data: JobStatusData, t: AppTranslator<"site">): JobOutcome | null {
  if (data.status === "completed" && data.artifactUrl) {
    return {
      kind: "completed",
      jobId: data.jobId,
      artifactUrl: data.artifactUrl,
    };
  }
  const target = {
    reportId: data.reportId,
    jobId: data.jobId,
    expectedGeneration: data.generation,
  };
  if (data.status === "failed") {
    return { kind: "failed", message: t("pdf.exportFailed"), target };
  }
  if (data.status === "recovery_required") {
    return { kind: "recovery_required", target };
  }
  return null;
}

// null means "keep polling": no status yet, the job is still queued, or the
// last check hit a transient transport failure — none of those is a terminal
// observation of the durable job. Only an observed terminal status or a
// deterministic client error (a stale stored job reads NOT_FOUND) ends it.
export function readJobOutcome(
  error: unknown,
  data: JobStatusData | undefined,
  copy: OutcomeCopy,
): JobOutcome | null {
  if (error !== null) return readStatusCheckFailure(error, copy);
  return data ? readObservedStatus(data, copy.t) : null;
}
