import { type Dispatch, type SetStateAction, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import type { JobOutcome, RecoveryTarget } from "./pdf-export-job-outcome";

interface RecoveryNotice extends RecoveryTarget {
  readonly locale: AppLocale | null;
  readonly quarantined: boolean;
}

interface FailureNotice {
  readonly reportId: string;
  readonly locale: AppLocale;
  readonly message: string;
  readonly target: RecoveryTarget | null;
}

export interface ScopedNotices {
  readonly recoveryRequired: boolean;
  readonly recoveryRetry: (RecoveryTarget & { readonly locale: AppLocale }) | null;
  readonly failureMessage: string | null;
  readonly setRecoveryNotice: Dispatch<SetStateAction<RecoveryNotice | null>>;
  readonly setFailureNotice: Dispatch<SetStateAction<FailureNotice | null>>;
}

// Reset on a changed report or language before rendering an old action.
export function useScopedNotices(reportId: string, locale: AppLocale): ScopedNotices {
  const basis = `${reportId}:${locale}`;
  const [noticeBasis, setNoticeBasis] = useState(basis);
  const [recoveryNotice, setRecoveryNotice] = useState<RecoveryNotice | null>(null);
  const [failureNotice, setFailureNotice] = useState<FailureNotice | null>(null);
  if (noticeBasis !== basis) {
    setNoticeBasis(basis);
    setRecoveryNotice(null);
    setFailureNotice(null);
  }
  const recovery = recoveryNotice?.reportId === reportId ? recoveryNotice : null;
  return {
    recoveryRequired: recovery?.quarantined === true,
    recoveryRetry: recovery?.locale === locale ? { ...recovery, locale } : null,
    failureMessage:
      failureNotice?.reportId === reportId && failureNotice.locale === locale
        ? failureNotice.message
        : null,
    setRecoveryNotice,
    setFailureNotice,
  };
}

function sameRecoveryTarget(current: RecoveryTarget | null, target: RecoveryTarget): boolean {
  return (
    current?.reportId === target.reportId &&
    current.jobId === target.jobId &&
    current.expectedGeneration === target.expectedGeneration
  );
}

// A late acknowledgement cannot discard a different report's newer failure.
export function clearObservedRecovery(state: ScopedNotices): void {
  const target = state.recoveryRetry;
  if (!target) return;
  state.setRecoveryNotice((current) =>
    current?.locale === target.locale && sameRecoveryTarget(current, target) ? null : current,
  );
  state.setFailureNotice((current) =>
    current?.locale === target.locale && sameRecoveryTarget(current.target, target)
      ? null
      : current,
  );
}

type OutcomeNoticeTarget = Pick<ScopedNotices, "setFailureNotice" | "setRecoveryNotice"> & {
  readonly reportId: string;
  readonly locale: AppLocale;
  readonly activeJobLocale: AppLocale | null;
};

export function showFailedOutcome(
  outcome: Exclude<JobOutcome, { kind: "completed" }>,
  target: OutcomeNoticeTarget,
): void {
  const { reportId, locale, activeJobLocale } = target;
  if (outcome.kind === "failed") {
    toast.error(outcome.message);
    target.setFailureNotice({
      reportId,
      locale,
      message: outcome.message,
      target: outcome.target ?? null,
    });
  }
  if (outcome.target?.reportId === reportId) {
    target.setRecoveryNotice({
      ...outcome.target,
      // Legacy stored IDs omitted the locale; the server still owns the job's
      // original language. Scope its explicit generation retry to this UI.
      locale: activeJobLocale ?? locale,
      quarantined: outcome.kind === "recovery_required",
    });
  }
}
