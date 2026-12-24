"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import type { LeadFormGeneration } from "../../../report-sections";
import type { LeadFormWritePort } from "../../../report-sections/client";
import { isLeadFormWriteConflict, useGenerationState } from "../../../report-sections/client";

interface FillFromInput {
  readonly targetSectionId: string;
  readonly sourceSectionId: string;
  readonly version: number;
}

interface FillFromConfirmationArgs {
  readonly autosaveDirty: boolean;
  readonly createInput: (sourceSectionId: string) => FillFromInput | null;
  readonly fillFrom: (input: FillFromInput) => Promise<void>;
}

function useFillFromConfirmation(
  generation: LeadFormGeneration | null,
  { autosaveDirty, createInput, fillFrom }: FillFromConfirmationArgs,
) {
  const [pendingInput, setPendingInput] = useGenerationState<FillFromInput | null>(
    generation,
    null,
  );
  return {
    pendingFillFrom: pendingInput !== null,
    handleFillFrom: (sourceSectionId: string) => {
      const input = createInput(sourceSectionId);
      if (input === null) return;
      if (autosaveDirty) {
        setPendingInput(input);
        return;
      }
      return fillFrom(input);
    },
    confirmPendingFillFrom: () => {
      if (pendingInput === null) return;
      const input = createInput(pendingInput.sourceSectionId);
      setPendingInput(null);
      if (input !== null) void fillFrom(input).catch(() => undefined);
    },
    cancelPendingFillFrom: () => {
      setPendingInput(null);
    },
  };
}

interface FillFromRequestArgs {
  readonly writePort: LeadFormWritePort;
  readonly onFilled: (section: ReportSectionReadModel) => void;
  readonly onConflict: () => void;
}

// Reports the failure and hands the caller an Error to rethrow.
function toastFillFailure(error: unknown, fallback: string): Error {
  const message = mutationErrorMessage(error, fallback);
  toast.error(message);
  return error instanceof Error ? error : new Error(message);
}

function useFillFromRequest({ writePort, onFilled, onConflict }: FillFromRequestArgs) {
  const t = useTranslations("leadPeriod");
  return async (input: FillFromInput) => {
    try {
      const result = await writePort.fillFrom(input);
      // Adopt the authoritative result as a self-write so the follow-up refetch
      // is not misreported as an external conflict.
      if (result.section) onFilled(result.section);
      toast.success(t("errors.fillSuccess"));
    } catch (error: unknown) {
      if (isLeadFormWriteConflict(error)) {
        onConflict();
        return;
      }
      throw toastFillFailure(error, t("errors.fillFailedTryAgain"));
    }
  };
}

interface LeadFormFillFromArgs extends FillFromRequestArgs {
  readonly generation: LeadFormGeneration | null;
  readonly sectionIdForActions: string | null;
  readonly autosaveDirty: boolean;
  readonly version: number;
}

interface LeadFormFillFromState {
  pendingFillFrom: boolean;
  handleFillFrom: (sourceSectionId: string) => Promise<void> | undefined;
  confirmPendingFillFrom: () => void;
  cancelPendingFillFrom: () => void;
  fillFromPending: boolean;
}

export function useLeadFormFillFrom({
  generation,
  sectionIdForActions,
  autosaveDirty,
  version,
  onConflict,
  onFilled,
  writePort,
}: LeadFormFillFromArgs): LeadFormFillFromState {
  const fillFrom = useFillFromRequest({ writePort, onFilled, onConflict });
  const confirmation = useFillFromConfirmation(generation, {
    autosaveDirty,
    createInput: (sourceSectionId) =>
      sectionIdForActions
        ? { targetSectionId: sectionIdForActions, sourceSectionId, version }
        : null,
    fillFrom,
  });

  return {
    fillFromPending: writePort.pending.fillFrom,
    ...confirmation,
  };
}
