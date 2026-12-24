"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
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
      <Button
        type="button"
        variant="destructive-outline"
        size="touch"
        className="rounded-[var(--radius)]"
        busy={mutation.isPending}
        onClick={requestConfirmation}
        aria-label={mutation.isPending ? undefined : revokeAria}
        title={revokeAria}
        data-testid="revoke-lead-button"
      >
        {!mutation.isPending && <RotateCcw strokeWidth={2} aria-hidden="true" className="size-4" />}
        <span>{mutation.isPending ? t("actions.revoking") : t("actions.revoke")}</span>
      </Button>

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
