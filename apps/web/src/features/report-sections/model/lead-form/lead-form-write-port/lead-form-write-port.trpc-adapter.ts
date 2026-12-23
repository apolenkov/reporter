"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import type { ItemOutcomeResult } from "@weeklyreport/shared";
import { useCallback, useMemo, useState } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../../shared/lib/errors/mutation-error-message";
import {
  invalidateDashboard,
  invalidateLeadForm,
  invalidateLeadHistory,
  invalidateLeadPlanOutcome,
} from "../../../../../shared/lib/query/cache-keys";
import { isConflictError } from "../../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../../shared/lib/trpc/trpc-context";
import { formSectionOf } from "../../form-section";
import {
  type LeadFormDraftSaveInput,
  type LeadFormOutcomeResult,
  LeadFormWriteError,
  type LeadFormWritePort,
} from "./lead-form-write-port";
import { useStoredDraftLedger } from "./stored-draft-ledger";

function normalizeWriteError(error: unknown, fallbackMessage: string): LeadFormWriteError {
  if (error instanceof LeadFormWriteError) return error;
  return new LeadFormWriteError(
    isConflictError(error) ? "conflict" : "error",
    mutationErrorMessage(error, fallbackMessage),
    { cause: error },
  );
}

const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

// A whole-section draft write may have been committed even when the caller
// sees a failure, so only a definite 4xx rejection is settled; a transport
// failure or server error is ambiguous and may be retried verbatim.
function normalizeDraftWriteError(error: unknown, fallbackMessage: string): LeadFormWriteError {
  const normalized = normalizeWriteError(error, fallbackMessage);
  if (normalized.kind === "conflict") return normalized;
  const status =
    error instanceof TRPCClientError
      ? (error.data as { httpStatus?: number } | undefined)?.httpStatus
      : undefined;
  const definite =
    status !== undefined && status >= HTTP_CLIENT_ERROR_MIN && status < HTTP_SERVER_ERROR_MIN;
  return new LeadFormWriteError(definite ? "restriction" : "ambiguous", normalized.message, {
    cause: error,
  });
}

/** Publishes an outcome command's section in the form's shape and records it in the ledger. */
function withOutcomeLedger<Input>(
  ledger: ReturnType<typeof useStoredDraftLedger>,
  run: (input: Input) => Promise<ItemOutcomeResult>,
) {
  return async (input: Input): Promise<LeadFormOutcomeResult> => {
    const result = await run(input);
    ledger.record(result.section);
    return { ...result, section: formSectionOf(result.section) };
  };
}

// Every section a write returns goes back to the form in the form's shape and
// into the ledger, which tells the next save what the server still holds.
function useFormSectionWrites() {
  const trpc = useTRPC();
  const ledger = useStoredDraftLedger();
  const { mutateAsync: saveDraft } = useMutation(trpc.reports.saveDraft.mutationOptions({}));
  const { mutateAsync: resolvePlan } = useMutation(trpc.leadForm.resolvePlan.mutationOptions({}));
  const { mutateAsync: restorePlan } = useMutation(trpc.leadForm.restorePlan.mutationOptions({}));
  const { mutateAsync: promotePlan } = useMutation(trpc.leadForm.promotePlan.mutationOptions({}));
  return useMemo(
    () => ({
      saveDraft: {
        mutateAsync: async (input: LeadFormDraftSaveInput) => {
          const deleted = ledger.deletionsFor(input);
          const saved = await saveDraft({
            ...input,
            ...(deleted.length > 0 ? { deletedIncompleteRecords: deleted } : {}),
          });
          ledger.record(saved);
          return formSectionOf(saved);
        },
      },
      resolvePlan: { mutateAsync: withOutcomeLedger(ledger, resolvePlan) },
      restorePlan: { mutateAsync: withOutcomeLedger(ledger, restorePlan) },
      promotePlan: { mutateAsync: withOutcomeLedger(ledger, promotePlan) },
    }),
    [ledger, promotePlan, resolvePlan, restorePlan, saveDraft],
  );
}

type Invalidate = (queryClient: QueryClient, trpc: ReturnType<typeof useTRPC>) => void;

const invalidateForm: Invalidate = (queryClient, trpc) => {
  invalidateLeadForm(queryClient, trpc);
};
const invalidateFormDashboardHistory: Invalidate = (queryClient, trpc) => {
  invalidateLeadForm(queryClient, trpc);
  invalidateDashboard(queryClient, trpc);
  invalidateLeadHistory(queryClient, trpc);
};

interface WriteSpec<Input> {
  invalidate: Invalidate;
  sectionOf: (input: Input) => string;
  normalize?: (error: unknown, fallbackMessage: string) => LeadFormWriteError;
}

interface SectionAttempt {
  readonly sectionId: string | null;
  readonly token: symbol;
}

/** A write with an unknown section covers every section, and any unknown write covers it. */
function requestsPendingIn(requests: readonly SectionAttempt[], sectionId: string | null) {
  return requests.some(
    (request) =>
      sectionId === null || request.sectionId === null || request.sectionId === sectionId,
  );
}

// One write: run the mutation, refresh the caches it touched, and surface only
// the normalized port error.
function useWrite<Input, Output>(
  mutation: { readonly mutateAsync: (input: Input) => Promise<Output> },
  spec: WriteSpec<Input>,
) {
  const { invalidate, sectionOf } = spec;
  const normalize = spec.normalize ?? normalizeWriteError;
  const t = useTranslations("leadShell");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [requests, setRequests] = useState<readonly SectionAttempt[]>([]);
  const write = useCallback(
    async (input: Input): Promise<Output> => {
      const attempt = { sectionId: sectionOf(input) || null, token: Symbol("section-write") };
      setRequests((current) => [...current, attempt]);
      try {
        const result = await mutation.mutateAsync(input);
        invalidate(queryClient, trpc);
        return result;
      } catch (error: unknown) {
        throw normalize(error, t("outcomes.writeFailed"));
      } finally {
        setRequests((current) => current.filter((request) => request.token !== attempt.token));
      }
    },
    [invalidate, mutation, normalize, queryClient, sectionOf, t, trpc],
  );
  return { write, pendingIn: (id: string | null) => requestsPendingIn(requests, id) };
}

const reportSectionOf = (input: { readonly reportSectionId: string }) => input.reportSectionId;
const fillTargetOf = (input: { readonly targetSectionId: string }) => input.targetSectionId;

const sectionWriteSpec: WriteSpec<{ readonly reportSectionId: string }> = {
  invalidate: invalidateForm,
  sectionOf: reportSectionOf,
};
const wideWriteSpec: WriteSpec<{ readonly reportSectionId: string }> = {
  invalidate: invalidateFormDashboardHistory,
  sectionOf: reportSectionOf,
};
const planWriteSpec: WriteSpec<{ readonly reportSectionId: string }> = {
  // Read at call time, so loading this module needs no plan invalidation.
  invalidate: (queryClient, trpc) => {
    invalidateLeadPlanOutcome(queryClient, trpc);
  },
  sectionOf: reportSectionOf,
};
const fillWriteSpec: WriteSpec<{ readonly targetSectionId: string }> = {
  invalidate: invalidateForm,
  sectionOf: fillTargetOf,
};
const draftWriteSpec: WriteSpec<LeadFormDraftSaveInput> = {
  ...sectionWriteSpec,
  normalize: normalizeDraftWriteError,
};

type WriteName = Exclude<keyof LeadFormWritePort, "pending">;

type PortHandles = {
  readonly [Name in WriteName]: {
    readonly write: LeadFormWritePort[Name];
    readonly pendingIn: (id: string | null) => boolean;
  };
};

function pendingFlags(
  sectionId: string | null,
  handles: PortHandles,
): LeadFormWritePort["pending"] {
  return {
    saveDraft: handles.saveDraft.pendingIn(sectionId),
    submit: handles.submit.pendingIn(sectionId),
    resolvePlan: handles.resolvePlan.pendingIn(sectionId),
    restorePlan: handles.restorePlan.pendingIn(sectionId),
    promotePlan: handles.promotePlan.pendingIn(sectionId),
    fillFrom: handles.fillFrom.pendingIn(sectionId),
    revoke: handles.revoke.pendingIn(sectionId),
    reopen: handles.requestReopen.pendingIn(sectionId),
  };
}

/** The port object: every write paired with its pending flag for the form. */
function buildWritePort(sectionId: string | null, handles: PortHandles): LeadFormWritePort {
  return {
    pending: pendingFlags(sectionId, handles),
    saveDraft: handles.saveDraft.write,
    submit: handles.submit.write,
    resolvePlan: handles.resolvePlan.write,
    restorePlan: handles.restorePlan.write,
    promotePlan: handles.promotePlan.write,
    fillFrom: handles.fillFrom.write,
    revoke: handles.revoke.write,
    requestReopen: handles.requestReopen.write,
  };
}

// Production adapter at the owned-network seam. Transport details and cache
// invalidation stay here; the editor implementation owns workflow decisions.
export function useLeadFormWritePort(sectionId: string | null): LeadFormWritePort {
  const trpc = useTRPC();
  const submitMutation = useMutation(trpc.reports.submit.mutationOptions({}));
  const sectionWrites = useFormSectionWrites();
  const fillFromMutation = useMutation(trpc.leadForm.fillFrom.mutationOptions({}));
  const revokeMutation = useMutation(trpc.leadForm.revoke.mutationOptions({}));
  const reopenMutation = useMutation(trpc.leadForm.requestReopen.mutationOptions({}));

  const saveDraft = useWrite(sectionWrites.saveDraft, draftWriteSpec);
  const submit = useWrite(submitMutation, wideWriteSpec);
  const resolvePlan = useWrite(sectionWrites.resolvePlan, planWriteSpec);
  const restorePlan = useWrite(sectionWrites.restorePlan, planWriteSpec);
  const promotePlan = useWrite(sectionWrites.promotePlan, planWriteSpec);
  const fillFrom = useWrite(fillFromMutation, fillWriteSpec);
  const revoke = useWrite(revokeMutation, wideWriteSpec);
  const requestReopen = useWrite(reopenMutation, sectionWriteSpec);

  return buildWritePort(sectionId, {
    saveDraft,
    submit,
    resolvePlan,
    restorePlan,
    promotePlan,
    fillFrom,
    revoke,
    requestReopen,
  });
}
