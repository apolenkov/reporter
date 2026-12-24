"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { useAppLocale } from "../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../../shared/lib/errors/mutation-error-message";
import type { LeadFormGeneration } from "../lead-form-generation";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { useGenerationState } from "../lead-form-write-port/use-generation-state";

function useCommittedGenerationCapture(generation: LeadFormGeneration | null) {
  const activation = useMemo(() => ({ generation }), [generation]);
  const currentActivation = useRef<typeof activation | null>(null);

  useEffect(() => {
    currentActivation.current = activation;
    return () => {
      currentActivation.current = null;
    };
  }, [activation]);

  return useCallback(() => {
    return generation !== null && currentActivation.current === activation
      ? () => currentActivation.current === activation
      : null;
  }, [activation, generation]);
}

interface LeadFormRevokeArgs {
  readonly generation: LeadFormGeneration | null;
  readonly sectionIdForActions: string | null;
  readonly onRevoked: () => void;
  readonly writePort: LeadFormWritePort;
}

interface LeadFormRevoke {
  revokePending: boolean;
  revokeFailure: string | null;
  showRevokeDialog: boolean;
  cancelRevoke: () => void;
  handleRevoke: () => void;
  confirmRevoke: () => void;
}

interface RevokeRun extends Omit<LeadFormRevokeArgs, "generation"> {
  readonly locale: ReturnType<typeof useAppLocale>;
  readonly captureGeneration: ReturnType<typeof useCommittedGenerationCapture>;
  readonly setShowRevokeDialog: (show: boolean) => void;
  readonly setRevokeFailure: (failure: string | null) => void;
}

async function runRevoke(run: RevokeRun): Promise<void> {
  const { sectionIdForActions, writePort, setShowRevokeDialog, setRevokeFailure } = run;
  const t = createTranslatorFor(run.locale, "leadHeader");
  const isCurrent = run.captureGeneration();
  if (!sectionIdForActions || !isCurrent) return;
  setRevokeFailure(null);
  try {
    await writePort.revoke({ reportSectionId: sectionIdForActions });
    if (!isCurrent()) return;
    setShowRevokeDialog(false);
    run.onRevoked();
    toast.success(t("toasts.sectionUnlocked"));
  } catch (error: unknown) {
    if (!isCurrent()) return;
    // The confirmation stays open and shows the reason with Retry.
    setRevokeFailure(mutationErrorMessage(error, t("toasts.revokeFailed")));
  }
}

export function useLeadFormRevoke({
  generation,
  sectionIdForActions,
  onRevoked,
  writePort,
}: LeadFormRevokeArgs): LeadFormRevoke {
  const locale = useAppLocale();
  const [showRevokeDialog, setShowRevokeDialog] = useGenerationState(generation, false);
  const [revokeFailure, setRevokeFailure] = useGenerationState<string | null>(generation, null);
  const captureGeneration = useCommittedGenerationCapture(generation);
  const run = { sectionIdForActions, onRevoked, writePort, locale, captureGeneration };

  return {
    revokePending: writePort.pending.revoke,
    revokeFailure,
    showRevokeDialog,
    cancelRevoke: () => {
      setShowRevokeDialog(false);
    },
    handleRevoke: () => {
      setRevokeFailure(null);
      setShowRevokeDialog(true);
    },
    confirmRevoke: () => void runRevoke({ ...run, setShowRevokeDialog, setRevokeFailure }),
  };
}
