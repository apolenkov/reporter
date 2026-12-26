import { toast } from "sonner";

import type { AppTranslator } from "../../../../../../i18n/provider";
import { undoDestinationAction } from "../overview-record-state/overview-undo";
import type { ConfirmedUndo } from "../use-overview-record-editor/use-overview-record-editor";
interface UndoAnnouncement {
  readonly offer: ConfirmedUndo;
  readonly message: string;
  readonly destination?: "current" | "next" | undefined;
  readonly context: {
    readonly offers: Set<ConfirmedUndo>;
    readonly undo: (offer: ConfirmedUndo) => boolean;
    readonly inScope: () => boolean;
  };
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadErrors">;
}

export function announceUndo({
  offer,
  message,
  destination,
  context,
  locale,
  t,
}: UndoAnnouncement): void {
  context.offers.add(offer);
  const release = () => {
    context.offers.delete(offer);
  };
  toast.success(message, {
    duration: 8000,
    ...undoDestinationAction(destination, offer.target, { inScope: context.inScope, locale }),
    action: {
      label: t("overview.undoLabel"),
      onClick: (event) => {
        if (!context.undo(offer)) event.preventDefault();
      },
    },
    onAutoClose: release,
    onDismiss: release,
  });
}
