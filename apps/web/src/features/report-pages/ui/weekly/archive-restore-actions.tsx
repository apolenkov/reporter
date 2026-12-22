"use client";

import type { PeriodStatus } from "@weeklyreport/shared";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ArchivePeriodDialog } from "../../../period";

const TOOLBAR_BUTTON_CLASS =
  "btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)] disabled:cursor-not-allowed disabled:opacity-50";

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
      <button
        type="button"
        className={TOOLBAR_BUTTON_CLASS}
        onClick={archived ? onRestore : requestArchive}
        disabled={mutationState.isLifecyclePending}
        aria-label={archived ? t("shell.restoreAria") : t("shell.archiveAria")}
      >
        {archived ? mutationState.restoreLabel : mutationState.archiveLabel}
      </button>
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
