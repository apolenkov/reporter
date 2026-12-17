"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../../../i18n/provider";
import type { AutosaveSnapshot } from "../../../../../report-sections/client";

export const SAVE_FAILURE_TOAST_ID = "lead-draft-save-failed";

// The header Retry scrolls away with the page, so a failed autosave also stays
// pinned at the top of the viewport until the draft saves again.
export function useSaveFailureNotice(autosave: AutosaveSnapshot, enabled: boolean): void {
  const t = useTranslations("leadHeader");
  const failed = enabled && autosave.state === "error";
  const { forceSave } = autosave;
  const raised = useRef(false);
  useEffect(() => {
    if (!failed) {
      if (raised.current) toast.dismiss(SAVE_FAILURE_TOAST_ID);
      raised.current = false;
      return;
    }
    raised.current = true;
    toast.error(t("toasts.draftNotSaved"), {
      id: SAVE_FAILURE_TOAST_ID,
      description: t("toasts.draftOnlyInTab"),
      duration: Number.POSITIVE_INFINITY,
      action: { label: t("toasts.retry"), onClick: () => void forceSave() },
    });
  }, [failed, forceSave, t]);
  useEffect(
    () => () => {
      if (raised.current) toast.dismiss(SAVE_FAILURE_TOAST_ID);
    },
    [],
  );
}
