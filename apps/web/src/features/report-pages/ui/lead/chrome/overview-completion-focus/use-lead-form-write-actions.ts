"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import { useLeadFormFillFrom, useLeadFormReopenRequest } from "../../../../../period/client";
import type { LeadSubmitReadiness } from "../../../../../report-sections";
import type { LeadFormGeneration, SubmitOutcome } from "../../../../../report-sections";
import type { LeadFormWritePort } from "../../../../../report-sections/client";
import { useGenerationState, useLeadFormRevoke } from "../../../../../report-sections/client";
import type { LeadFormDialogsWriteActions } from "../lead-form-dialogs/lead-form-dialogs";
import type { LeadFormHeaderWriteActions } from "../lead-form-dialogs/lead-form-header-actions";

export type LeadFormWriteActions = LeadFormDialogsWriteActions &
  LeadFormHeaderWriteActions & { readonly handleSubmit: () => void };

interface UseLeadFormWriteActionsArgs {
  readonly generation: LeadFormGeneration | null;
  readonly sectionIdForActions: string | null;
  readonly autosaveDirty: boolean;
  readonly submitReadiness: LeadSubmitReadiness;
  readonly submit: () => Promise<SubmitOutcome>;
  readonly version: number;
  readonly onRevoked: () => void;
  readonly onConflict: () => void;
  readonly adoptServerSection: (section: ReportSectionReadModel) => void;
  readonly writePort: LeadFormWritePort;
}

function surfaceReadinessBlocker(
  submitReadiness: LeadSubmitReadiness,
  t: AppTranslator<"leadHeader">,
): void {
  const issue = submitReadiness.blockingIssues.at(0);
  if (!issue) return;
  const message = issue.id.startsWith("risk-stage:") ? t("toasts.specifyRiskStages") : issue.label;
  toast.error(message);
}

type SubmitConfirmationArgs = Pick<
  UseLeadFormWriteActionsArgs,
  "generation" | "submitReadiness" | "submit"
>;

function announceSubmission(t: AppTranslator<"leadHeader">): void {
  toast.success(t("toasts.reportSubmitted"));
  // Once the dialog unmounts, its Submit trigger is gone on the locked form.
  const heading = document.querySelector<HTMLElement>("[data-report-heading]");
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) heading?.focus();
  });
}

// Readiness is re-checked when the dialog is confirmed, not only when it
// opens: the draft can go stale while the confirmation sits on screen.
function useSubmitConfirmation({ generation, submitReadiness, submit }: SubmitConfirmationArgs) {
  const t = useTranslations("leadHeader");
  const [showSubmitConfirm, setShowSubmitConfirm] = useGenerationState(generation, false);
  const handleSubmit = () => {
    if (!submitReadiness.canOpenConfirmation) {
      surfaceReadinessBlocker(submitReadiness, t);
      return;
    }
    setShowSubmitConfirm(true);
  };

  const handleConfirmSubmit = () => {
    if (!submitReadiness.canOpenConfirmation) {
      setShowSubmitConfirm(false);
      surfaceReadinessBlocker(submitReadiness, t);
      return;
    }
    void submit().then((outcome) => {
      if (outcome === "submitted") {
        setShowSubmitConfirm(false);
        announceSubmission(t);
      }
    });
  };

  const cancelSubmit = () => {
    setShowSubmitConfirm(false);
  };
  return { showSubmitConfirm, cancelSubmit, handleSubmit, handleConfirmSubmit };
}

// Dialog lifecycle (submit confirm, revoke, reopen, fill-from); draft owns state.
export function useLeadFormWriteActions(args: UseLeadFormWriteActionsArgs): LeadFormWriteActions {
  const { generation, sectionIdForActions, writePort } = args;
  const target = { generation, sectionIdForActions, writePort };
  const revoke = useLeadFormRevoke({ ...target, onRevoked: args.onRevoked });
  const reopen = useLeadFormReopenRequest(target);
  const fillFrom = useLeadFormFillFrom({
    ...target,
    autosaveDirty: args.autosaveDirty,
    version: args.version,
    onConflict: args.onConflict,
    onFilled: args.adoptServerSection,
  });
  const submitConfirmation = useSubmitConfirmation(args);

  return {
    ...revoke,
    ...reopen,
    ...fillFrom,
    ...submitConfirmation,
    submitPending: args.submitReadiness.submitPending,
  };
}
