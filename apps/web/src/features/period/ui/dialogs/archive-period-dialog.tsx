"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";

interface ArchivePeriodDialogProps {
  readonly open: boolean;
  readonly periodLabel: string;
  readonly isPending: boolean;
  readonly failure: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

// Archive confirmation of the Admin list and the report page. Archiving can be
// undone from the archive, so it keeps the neutral tone.
export function ArchivePeriodDialog({
  open,
  periodLabel,
  isPending,
  failure,
  onConfirm,
  onCancel,
}: ArchivePeriodDialogProps): JSX.Element {
  const t = useTranslations("periodActions");
  return (
    <ConfirmationDialog
      open={open}
      title={t("confirm.archiveTitle")}
      description={
        <>
          <p className="mb-1 break-words font-semibold text-[var(--color-foreground)]">
            {periodLabel}
          </p>
          <p>{t("confirm.archiveDescription")}</p>
        </>
      }
      confirmLabel={t("confirm.archiveLabel")}
      pendingLabel={t("confirm.archivePending")}
      isPending={isPending}
      failure={failure}
      onClose={onCancel}
      onConfirm={onConfirm}
    />
  );
}
