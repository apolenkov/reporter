import { useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { DraftPatch } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewAcknowledgedItem } from "../overview-editor-recovery/overview-editor-recovery";
import { type UndoTarget, workSignature } from "../overview-record-state/overview-undo";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface Offer {
  target: UndoTarget;
  scope: string;
  signature: string;
  reverse: (editor: ReadyEditor) => DraftPatch | null;
  message: string;
}

type CreatedEntry = NonNullable<ReturnType<typeof overviewAcknowledgedItem>>;

// Undo removes exactly the created row, and only while it is still in its week.
function createdEntryReversal(created: CreatedEntry): Offer["reverse"] {
  return (ready) => {
    const items =
      created.week === "current"
        ? ready.view.viewModel.ownCurrentWeekItems
        : ready.view.viewModel.ownNextWeekItems;
    if (!items.some((row) => row.stableId === created.stableId)) return null;
    return {
      kind: "week-items",
      week: created.week,
      items: items.filter((row) => row.stableId !== created.stableId),
    };
  };
}

export function useEntryUndo(
  editor: ReadyEditor | null,
  dialog: OverviewItemDialogState | null,
  announce: (offer: Offer) => void,
): void {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (
      !editor ||
      dialog?.mode !== "create" ||
      !dialog.submission ||
      previous.current === dialog.submission.token
    )
      return;
    const created = overviewAcknowledgedItem(editor, dialog, locale);
    if (!created) return;
    previous.current = dialog.submission.token;
    const target = { kind: "item" as const, stableId: created.stableId };
    announce({
      target,
      scope: editor.draft.receiptScope,
      signature: workSignature(editor.draft.section, target),
      message: t("overview.entrySaved"),
      reverse: createdEntryReversal(created),
    });
  }, [editor, dialog, announce, locale, t]);
}
