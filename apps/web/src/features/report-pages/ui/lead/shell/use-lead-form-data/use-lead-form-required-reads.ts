import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useRef, useState } from "react";

export interface RequiredRead {
  readonly isError: boolean;
  readonly isPending: boolean;
  readonly isFetching: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly refetch: (options: { cancelRefetch: boolean }) => Promise<unknown>;
}

export interface LeadFormStaleReads {
  readonly updatedAt: number;
  readonly isRetrying: boolean;
  readonly retry: () => Promise<unknown>;
}

export type LeadFormRequiredReadState =
  | { readonly status: "loading" | "unavailable" }
  | { readonly status: "no-active" | "ready"; readonly stale: LeadFormStaleReads | null }
  | {
      readonly status: "error";
      readonly isRetrying: boolean;
      readonly retry: () => Promise<unknown>;
    };

interface RetryAttempt {
  readonly scope: string | null;
  readonly supporting: boolean;
  readonly missingData: boolean;
}

/** A read beside the form, the co-authors' records: its failed refresh joins the one notice. */
export function withSideRead(
  state: LeadFormRequiredReadState,
  read: RequiredRead | null,
): LeadFormRequiredReadState {
  if (state.status !== "ready" && state.status !== "no-active") return state;
  if (!read?.isError || read.data === undefined) return state;
  const form = state.stale;
  return {
    ...state,
    stale: {
      updatedAt: Math.min(form?.updatedAt ?? read.dataUpdatedAt, read.dataUpdatedAt),
      isRetrying: form?.isRetrying === true || read.isFetching,
      retry: () => Promise.all([form?.retry(), read.refetch({ cancelRefetch: false })]),
    },
  };
}

function missingSectionNeedsRecovery(
  failedReads: readonly RequiredRead[],
  attempt: RetryAttempt | null,
): boolean {
  return failedReads.length > 0 || attempt?.supporting === true;
}

const missingSectionState = (active: RequiredRead) =>
  ({ status: active.isPending ? "loading" : "unavailable" }) as const;

function failedRequiredReads(input: {
  readonly sectionUnavailable: boolean;
  readonly active: RequiredRead;
  readonly section: RequiredRead;
  readonly history: RequiredRead;
  readonly companions: readonly RequiredRead[];
}): RequiredRead[] {
  // Without a section there is no form, so a failed input of the form changes nothing.
  const reads = input.sectionUnavailable
    ? [input.active, input.history]
    : [input.active, input.section, input.history, ...input.companions];
  return reads.filter((query) => query.isError);
}

function failedReadNeedsErrorState(input: {
  readonly sectionUnavailable: boolean;
  readonly activeData: ReportSectionReadModel | null | undefined;
  readonly failedReads: readonly RequiredRead[];
  readonly staleReads: readonly RequiredRead[];
  readonly retryingMissingData: boolean;
}): boolean {
  if (input.sectionUnavailable) return true;
  if (input.activeData === null) return false;
  return input.retryingMissingData || input.staleReads.length < input.failedReads.length;
}

function retryAttemptOf(
  scope: string | null,
  sectionUnavailable: boolean,
  failedReads: readonly RequiredRead[],
): RetryAttempt {
  return {
    scope,
    supporting: sectionUnavailable,
    missingData: failedReads.some((query) => query.data === undefined),
  };
}

interface RequiredReadsRetry {
  readonly retrying: boolean;
  readonly retryAttempt: RetryAttempt | null;
  readonly retry: () => Promise<unknown>;
}

function useRequiredReadsRetry(
  scope: string | null,
  sectionUnavailable: boolean,
  failedReads: readonly RequiredRead[],
): RequiredReadsRetry {
  const [retryAttempt, setRetryAttempt] = useState<RetryAttempt | null>(null);
  const inFlight = useRef<{
    readonly attempt: RetryAttempt;
    readonly promise: Promise<unknown>;
  } | null>(null);
  const retrying = retryAttempt?.scope === scope;
  const retry = () => {
    if (inFlight.current?.attempt.scope === scope) return inFlight.current.promise;
    const attempt = retryAttemptOf(scope, sectionUnavailable, failedReads);
    setRetryAttempt(attempt);
    const promise = Promise.all(
      failedReads.map((query) => query.refetch({ cancelRefetch: false })),
    ).finally(() => {
      if (inFlight.current?.attempt === attempt) inFlight.current = null;
      setRetryAttempt((current) => (current === attempt ? null : current));
    });
    inFlight.current = { attempt, promise };
    return promise;
  };
  return { retrying, retryAttempt, retry };
}

interface LeadFormRequiredReadsInput {
  readonly scope: string | null;
  readonly enabled: boolean;
  readonly activeData: ReportSectionReadModel | null | undefined;
  readonly sectionUnavailable: boolean;
  readonly active: RequiredRead;
  readonly section: RequiredRead;
  readonly history: RequiredRead;
  // Read-only inputs to the form: a failed one must not fall back to a default.
  readonly companions: readonly RequiredRead[];
}

type RequiredReadsProgress = RequiredReadsRetry & {
  readonly failedReads: readonly RequiredRead[];
};

function staleNotice(
  staleReads: readonly RequiredRead[],
  { retrying, retry }: RequiredReadsProgress,
): LeadFormStaleReads | null {
  if (staleReads.length === 0) return null;
  return {
    updatedAt: Math.min(...staleReads.map((query) => query.dataUpdatedAt)),
    isRetrying: retrying || staleReads.some((query) => query.isFetching),
    retry,
  };
}

function settledReadState(
  { activeData, active, section, history }: LeadFormRequiredReadsInput,
  stale: LeadFormStaleReads | null,
): LeadFormRequiredReadState {
  if (activeData === null) return { status: "no-active", stale };
  if ([active, section, history].some((query) => query.isPending)) {
    return { status: "loading" };
  }
  return { status: "ready", stale };
}

function answeredReadState(
  input: LeadFormRequiredReadsInput,
  progress: RequiredReadsProgress,
): LeadFormRequiredReadState {
  const { sectionUnavailable, activeData } = input;
  const { failedReads, retrying, retryAttempt, retry } = progress;
  const staleReads = failedReads.filter((query) => query.data !== undefined);
  const retryingMissingData = retryAttempt !== null && retrying && retryAttempt.missingData;
  if (
    failedReadNeedsErrorState({
      sectionUnavailable,
      activeData,
      failedReads,
      staleReads,
      retryingMissingData,
    })
  ) {
    return {
      status: "error",
      isRetrying: retrying || failedReads.some((query) => query.isFetching),
      retry,
    };
  }
  return settledReadState(input, staleNotice(staleReads, progress));
}

export function useLeadFormRequiredReads(
  input: LeadFormRequiredReadsInput,
): LeadFormRequiredReadState {
  const { scope, enabled, sectionUnavailable, active } = input;
  const failedReads = failedRequiredReads(input);
  const { retrying, retryAttempt, retry } = useRequiredReadsRetry(
    scope,
    sectionUnavailable,
    failedReads,
  );

  if (!enabled) return { status: "loading" };
  // Without an answer about the open week the screen cannot tell a missing section
  // from a missing report.
  if (
    sectionUnavailable &&
    !missingSectionNeedsRecovery(failedReads, retrying ? retryAttempt : null)
  )
    return missingSectionState(active);
  return answeredReadState(input, { failedReads, retrying, retryAttempt, retry });
}
