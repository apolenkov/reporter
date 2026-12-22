"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import {
  invalidateLeadForm,
  invalidateLeadHistory,
  invalidateSubmissionDashboard,
} from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";

interface RevokeLeadButtonProps {
  readonly reportSectionId: string;
  readonly leadName: string;
  readonly onMutated: () => void;
}

function useRevokeMutation(leadName: string, onMutated: () => void) {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.leadForm.revoke.mutationOptions({
      onSuccess: () => {
        toast.success(t("actions.revokeSuccess", { name: leadName }));
        invalidateSubmissionDashboard(queryClient, trpc);
        invalidateLeadForm(queryClient, trpc);
        invalidateLeadHistory(queryClient, trpc);
        onMutated();
      },
    }),
  );
}

export function RevokeLeadButton({
  reportSectionId,
  leadName,
  onMutated,
}: RevokeLeadButtonProps): React.JSX.Element {
  const t = useTranslations("headDashboard");
  const [open, setOpen] = useState(false);
  const mutation = useRevokeMutation(leadName, onMutated);

  const requestConfirmation = (): void => {
    mutation.reset();
    setOpen(true);
  };

  const revokeAria = t("actions.revokeAria", { name: leadName });

  return (
    <>
      <button
        type="button"
        onClick={requestConfirmation}
        disabled={mutation.isPending}
        aria-busy={mutation.isPending}
        aria-label={revokeAria}
        title={revokeAria}
        data-testid="revoke-lead-button"
        className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[color-mix(in_srgb,var(--color-destructive)_60%,transparent)] bg-[var(--color-card)] px-2 py-1 text-compact font-semibold text-[var(--color-destructive)] transition-colors hover:bg-[var(--color-status-blocked-bg)] disabled:cursor-default disabled:opacity-60 max-md:min-h-[var(--touch-target-min)]"
      >
        <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
        <span>{mutation.isPending ? t("actions.revoking") : t("actions.revoke")}</span>
      </button>

      <ConfirmationDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => mutation.mutate({ reportSectionId }, { onSuccess: () => setOpen(false) })}
        title={t("actions.revokeDialogTitle")}
        description={t("actions.revokeDialogDescription", { name: leadName })}
        confirmLabel={t("actions.revoke")}
        pendingLabel={t("actions.revoking")}
        isPending={mutation.isPending}
        failure={mutationFailure(mutation.error, t("actions.revokeFailed", { name: leadName }))}
        variant="destructive"
      />
    </>
  );
}
