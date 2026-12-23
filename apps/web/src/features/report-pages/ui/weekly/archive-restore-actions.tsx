"use client";

import type { PeriodStatus } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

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
  restoreAria: string,
  archiveAria: string,
): string | undefined {
  if (isLifecyclePending) return undefined;
  return archived ? restoreAria : archiveAria;
}

// Archiving leaves the period published, so the two states are told apart by
// `archived` alone — offering Archive on an archived report would only 409.
// Both states share one button element, so focus survives the flip.
export function ArchiveRestoreActions({
  archived,
  periodStatus,
  periodLabel,
  onArchive,
  onRestore,
  onClearFailure,
  mutationState,
}: ArchiveRestoreActionsProps): JSX.Element | null {
  const t = useTranslations("headReports");
  const [confirming, setConfirming] = useState(false);

  if (!archived && periodStatus !== "published") {
    return null;
  }

  function requestArchive() {
    onClearFailure();
    setConfirming(true);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={archived ? onRestore : requestArchive}
        disabled={mutationState.isLifecyclePending}
        aria-label={lifecycleAriaLabel(
          archived,
          mutationState.isLifecyclePending,
          t("shell.restoreAria"),
          t("shell.archiveAria"),
        )}
      >
        {archived ? mutationState.restoreLabel : mutationState.archiveLabel}
      </Button>
      <ArchivePeriodDialog
        open={confirming}
        periodLabel={periodLabel}
        isPending={mutationState.isLifecyclePending}
        failure={mutationState.archiveFailure}
        onConfirm={() => onArchive(() => setConfirming(false))}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
