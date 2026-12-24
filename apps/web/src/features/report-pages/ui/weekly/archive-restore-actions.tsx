"use client";

import type { PeriodStatus } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type Dispatch, type JSX, type SetStateAction, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ArchivePeriodDialog } from "../../../period";

// The page collapses publish, reopen, archive and restore into one lifecycle
// guard, so an archive/restore click cannot race another period transition.
interface ArchivalMutationState {
  readonly isLifecyclePending: boolean;
  readonly archiveLabel: string;
  readonly restoreLabel: string;
  // Reason of the last refused archive, shown in its open confirmation.
  readonly archiveFailure?: string | undefined;
}

interface ArchiveRestoreActionsProps {
  readonly archived: boolean;
  readonly periodStatus: PeriodStatus;
  readonly periodLabel: string;
  readonly onArchive: (onSuccess: () => void) => void;
  readonly onRestore: () => void;
  readonly onClearFailure: () => void;
  readonly mutationState: ArchivalMutationState;
}

function lifecycleAriaLabel(
  archived: boolean,
  isLifecyclePending: boolean,
  labels: { readonly restore: string; readonly archive: string },
): string | undefined {
  if (isLifecyclePending) return undefined;
  return archived ? labels.restore : labels.archive;
}

function LifecycleButton({
  archived,
  mutationState,
  onClick,
}: {
  readonly archived: boolean;
  readonly mutationState: ArchivalMutationState;
  readonly onClick: () => void;
}) {
  const t = useTranslations("headReports");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={mutationState.isLifecyclePending}
      aria-label={lifecycleAriaLabel(archived, mutationState.isLifecyclePending, {
        restore: t("shell.restoreAria"),
        archive: t("shell.archiveAria"),
      })}
    >
      {archived ? mutationState.restoreLabel : mutationState.archiveLabel}
    </Button>
  );
}

// Binds the dialog's plain dismissal to the local confirming flag.
function confirmDialogDismiss(setConfirming: Dispatch<SetStateAction<boolean>>): () => void {
  return () => {
    setConfirming(false);
  };
}

// Runs the archive request; its success closes the dialog.
function confirmDialogArchive(
  onArchive: (onSuccess: () => void) => void,
  setConfirming: Dispatch<SetStateAction<boolean>>,
): () => void {
  return () => {
    onArchive(() => {
      setConfirming(false);
    });
  };
}

// Archiving leaves the period published, so the two states are told apart by
// `archived` alone — offering Archive on an archived report would only 409.
// Both states share one button element, so focus survives the flip.
export function ArchiveRestoreActions(props: ArchiveRestoreActionsProps): JSX.Element | null {
  const { archived, mutationState, periodStatus } = props;
  const [confirming, setConfirming] = useState(false);

  if (!archived && periodStatus !== "published") {
    return null;
  }
  function requestArchive() {
    props.onClearFailure();
    setConfirming(true);
  }

  return (
    <>
      <LifecycleButton
        archived={archived}
        mutationState={mutationState}
        onClick={archived ? props.onRestore : requestArchive}
      />
      <ArchivePeriodDialog
        open={confirming}
        periodLabel={props.periodLabel}
        isPending={mutationState.isLifecyclePending}
        failure={mutationState.archiveFailure}
        onConfirm={confirmDialogArchive(props.onArchive, setConfirming)}
        onCancel={confirmDialogDismiss(setConfirming)}
      />
    </>
  );
}
