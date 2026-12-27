"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { RotateCcw } from "lucide-react";
import { type Dispatch, type SetStateAction, useState } from "react";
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

function RevokeTrigger({
  pending,
  leadName,
  onClick,
}: {
  readonly pending: boolean;
  readonly leadName: string;
  readonly onClick: () => void;
}) {
  const t = useTranslations("headDashboard");
  const [idleLabel, busyLabel] = [t("actions.revoke"), t("actions.revoking")] as const;
  const revokeAria = t("actions.revokeAria", { name: leadName });
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="touch"
      className="rounded-[var(--radius)]"
      busy={pending}
      reserveLabels={[idleLabel, busyLabel]}
      onClick={onClick}
      aria-label={pending ? undefined : revokeAria}
      title={revokeAria}
      data-testid="revoke-lead-button"
    >
      {!pending && <RotateCcw strokeWidth={2} aria-hidden="true" className="size-4" />}
      <span>{pending ? busyLabel : idleLabel}</span>
    </Button>
  );
}

interface RevokeDialogProps {
  readonly open: boolean;
  readonly leadName: string;
  readonly mutation: ReturnType<typeof useRevokeMutation>;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

function RevokeDialog({ open, leadName, mutation, onClose, onConfirm }: RevokeDialogProps) {
  const t = useTranslations("headDashboard");
  return (
    <ConfirmationDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      title={t("actions.revokeDialogTitle")}
      description={t("actions.revokeDialogDescription", { name: leadName })}
      confirmLabel={t("actions.revoke")}
      pendingLabel={t("actions.revoking")}
      isPending={mutation.isPending}
      failure={mutationFailure(mutation.error, t("actions.revokeFailed", { name: leadName }))}
      variant="destructive"
    />
  );
}

type OpenSetter = Dispatch<SetStateAction<boolean>>;

// Dialog handlers bound to the button's open flag, so the render stays short.
function cancelRevocation(setOpen: OpenSetter): () => void {
  return () => {
    setOpen(false);
  };
}

function confirmRevocation(
  mutation: ReturnType<typeof useRevokeMutation>,
  reportSectionId: string,
  setOpen: OpenSetter,
): () => void {
  return () => {
    mutation.mutate(
      { reportSectionId },
      {
        onSuccess: () => {
          setOpen(false);
        },
      },
    );
  };
}

export function RevokeLeadButton({
  reportSectionId,
  leadName,
  onMutated,
}: RevokeLeadButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const mutation = useRevokeMutation(leadName, onMutated);
  const requestConfirmation = (): void => {
    mutation.reset();
    setOpen(true);
  };

  return (
    <>
      <RevokeTrigger
        pending={mutation.isPending}
        leadName={leadName}
        onClick={requestConfirmation}
      />
      <RevokeDialog
        open={open}
        leadName={leadName}
        mutation={mutation}
        onClose={cancelRevocation(setOpen)}
        onConfirm={confirmRevocation(mutation, reportSectionId, setOpen)}
      />
    </>
  );
}
