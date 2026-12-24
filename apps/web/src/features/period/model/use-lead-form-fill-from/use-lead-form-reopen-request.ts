"use client";

import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import type { LeadFormGeneration } from "../../../report-sections";
import type { LeadFormWritePort } from "../../../report-sections/client";
import { useGenerationState } from "../../../report-sections/client";

function useReopenDialog(generation: LeadFormGeneration | null) {
  const [show, setShow] = useGenerationState(generation, false);
  // Rejections stay in the dialog so the lead can amend the reason and retry.
  const [error, setError] = useGenerationState<string | null>(generation, null);
  return {
    error,
    setError,
    show,
    open: () => {
      setError(null);
      setShow(true);
    },
    close: () => {
      setShow(false);
      setError(null);
    },
  };
}

interface LeadFormReopenRequestState {
  reopenPending: boolean;
  reopenError: string | null;
  showReopenDialog: boolean;
  openReopenDialog: () => void;
  closeReopenDialog: () => void;
  handleRequestReopen: (reason: string | undefined) => void;
}

interface ReopenRequestArgs {
  readonly generation: LeadFormGeneration | null;
  readonly sectionIdForActions: string | null;
  readonly writePort: LeadFormWritePort;
}

function useSendReopenRequest(
  { sectionIdForActions, writePort }: Omit<ReopenRequestArgs, "generation">,
  dialog: ReturnType<typeof useReopenDialog>,
) {
  const t = useTranslations("leadPeriod");
  return async (reason: string | undefined) => {
    if (!sectionIdForActions) return;
    try {
      await writePort.requestReopen({
        reportSectionId: sectionIdForActions,
        ...(reason ? { reason } : {}),
      });
      dialog.close();
      toast.success(t("errors.reopenSent"));
    } catch (error: unknown) {
      dialog.setError(mutationErrorMessage(error, t("errors.reopenFailed")));
    }
  };
}

export function useLeadFormReopenRequest({
  generation,
  sectionIdForActions,
  writePort,
}: ReopenRequestArgs): LeadFormReopenRequestState {
  const dialog = useReopenDialog(generation);
  const requestReopen = useSendReopenRequest({ sectionIdForActions, writePort }, dialog);

  return {
    reopenPending: writePort.pending.reopen,
    reopenError: dialog.error,
    showReopenDialog: dialog.show,
    openReopenDialog: dialog.open,
    closeReopenDialog: dialog.close,
    handleRequestReopen: (reason: string | undefined) => {
      void requestReopen(reason);
    },
  };
}
