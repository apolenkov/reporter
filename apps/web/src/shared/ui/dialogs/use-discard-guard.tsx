"use client";

import { type Dispatch, type ReactNode, type SetStateAction, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "./confirmation-dialog";

interface DismissalState {
  readonly isPending: boolean;
  readonly isDirty: boolean;
  readonly onDiscard: () => void;
  readonly onAskToDiscard: () => void;
}

// Binds the confirmation's open flag for the guard below.
function askingFlag(setIsAsking: Dispatch<SetStateAction<boolean>>, asking: boolean): () => void {
  return () => {
    setIsAsking(asking);
  };
}

function requestCloseHandler({
  isPending,
  isDirty,
  onDiscard,
  onAskToDiscard,
}: DismissalState): () => void {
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
    requestClose: requestCloseHandler({
      isPending,
      isDirty,
      onDiscard,
      onAskToDiscard: askingFlag(setIsAsking, true),
    }),
    discardDialog: (
      <ConfirmationDialog
        open={isAsking}
        onClose={askingFlag(setIsAsking, false)}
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

// Dialogs mount on open, so the first rendered form is the saved one. Any
// later difference makes every way out ask before it drops the input.
export function useFormDiscardGuard({
  form,
  isSaving,
  onClose,
}: {
  readonly form: object;
  readonly isSaving: boolean;
  readonly onClose: () => void;
}): {
  readonly requestClose: () => void;
  readonly discardDialog: ReactNode;
  readonly isDirty: boolean;
} {
  const [openedWith] = useState(() => JSON.stringify(form));
  const isDirty = JSON.stringify(form) !== openedWith;
  return { ...useDiscardGuard(isDirty, onClose, isSaving), isDirty };
}
