import type { EditableListHandlers } from "../../../shared/hooks/dialogs/create-editable-list-handlers";
import type { UseEditableListDialogResult } from "../../../shared/hooks/dialogs/editable-list-dialog.types";
import type { KanbanItem, Product, RiskEntry } from "./status-overview-next-step/types";

export interface ItemDialogSectionData {
  readonly products?: readonly Product[] | undefined;
  readonly activities?: readonly { id: string; name: string }[] | undefined;
  readonly currentUserName?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks?: readonly number[] | undefined;
  readonly risks?: readonly RiskEntry[] | undefined;
}

interface ItemDialogProps {
  readonly dialogKey: string;
  readonly open: boolean;
  readonly editItem: KanbanItem | null;
  readonly products: readonly Product[];
  readonly activities: readonly { id: string; name: string }[] | undefined;
  readonly week: "current" | "next";
  readonly currentUserName: string | undefined;
  readonly createSeedProductId: string | undefined;
  readonly createSeedActivityId: string | undefined;
  readonly stagesForProduct: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks: readonly number[] | undefined;
  readonly risks: readonly RiskEntry[] | undefined;
  readonly onSave: (next: KanbanItem) => void;
  readonly onCancel: () => void;
  readonly pendingDelete: KanbanItem | null;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
}

function dialogActions(
  dialog: UseEditableListDialogResult<KanbanItem>,
  handlers: EditableListHandlers<KanbanItem>,
): Pick<
  ItemDialogProps,
  "onSave" | "onCancel" | "pendingDelete" | "onConfirmDelete" | "onCancelDelete"
> {
  return {
    onSave: handlers.handleDialogSave,
    onCancel: handlers.handleDialogCancel,
    pendingDelete: dialog.pendingDelete,
    onConfirmDelete: handlers.confirmDelete,
    onCancelDelete: dialog.clearPendingDelete,
  };
}

function createSeeds(
  dialogState: UseEditableListDialogResult<KanbanItem>["dialogState"],
): Pick<ItemDialogProps, "createSeedProductId" | "createSeedActivityId"> {
  const isCreate = dialogState.open && dialogState.mode === "create";
  return {
    createSeedProductId: isCreate ? dialogState.seedProductId : undefined,
    createSeedActivityId: isCreate ? dialogState.seedActivityId : undefined,
  };
}

export function buildItemDialogProps({
  section,
  dialog,
  handlers,
  week,
}: {
  readonly section: ItemDialogSectionData;
  readonly dialog: UseEditableListDialogResult<KanbanItem>;
  readonly handlers: EditableListHandlers<KanbanItem>;
  readonly week: "current" | "next";
}): ItemDialogProps {
  const { dialogState } = dialog;
  const isEdit = dialogState.open && dialogState.mode === "edit";

  return {
    dialogKey: dialog.dialogKey,
    open: dialogState.open,
    editItem: isEdit ? dialogState.entity : null,
    products: section.products ?? [],
    activities: section.activities,
    week,
    currentUserName: section.currentUserName,
    ...createSeeds(dialogState),
    stagesForProduct: section.stagesForProduct,
    ownPeriodRanks: section.ownPeriodRanks,
    risks: section.risks,
    ...dialogActions(dialog, handlers),
  };
}
