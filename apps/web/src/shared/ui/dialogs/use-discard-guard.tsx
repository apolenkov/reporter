"use client";

import { type ReactNode, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "./confirmation-dialog";

function requestCloseHandler(
  isPending: boolean,
  isDirty: boolean,
  onDiscard: () => void,
  onAskToDiscard: () => void,
): () => void {
  if (isPending) return () => undefined;
  if (isDirty) return onAskToDiscard;
  return onDiscard;
}

// Routes every dismissal (Escape, backdrop, Cancel) through a "Discard
// changes?" confirmation while the draft is dirty; a clean draft closes at once
// and an in-flight save ignores dismissal.
export function useDiscardGuard(
  isDirty: boolean,
  onDiscard: () => void,
  isPending = false,
): { readonly requestClose: () => void; readonly discardDialog: ReactNode } {
  const [isAsking, setIsAsking] = useState(false);
  const t = useTranslations("leadRecords");
  return {
    requestClose: requestCloseHandler(isPending, isDirty, onDiscard, () => setIsAsking(true)),
    discardDialog: (
      <ConfirmationDialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        onConfirm={onDiscard}
        title={t("shared.dialogs.discardTitle")}
        description={t("shared.dialogs.discardDescription")}
        confirmLabel={t("shared.dialogs.discardConfirm")}
        cancelLabel={t("shared.dialogs.keepEditing")}
        variant="destructive"
        isPending={isPending}
      />
    ),
  };
}
