"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import type { UnifiedActivityEntry } from "../../model/activity/unified-activity-entry";
import type { UnifiedActivityEditState } from "../../model/activity/use-unified-activity-editing";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { ItemEditDialog, type ItemEditDialogProps } from "../item-edit-dialog/item-edit-dialog";

interface UnifiedActivityDialogsProps {
  readonly editState: UnifiedActivityEditState | null;
  readonly pendingDelete: UnifiedActivityEntry | null;
  readonly products: readonly Product[];
  readonly activities?: ItemEditDialogProps["activities"];
  readonly currentUserName?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks?: readonly number[] | undefined;
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly onSave: (next: KanbanItem) => void;
  readonly onCancelEdit: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
}

type ActivityEditDialogProps = Omit<
  UnifiedActivityDialogsProps,
  "pendingDelete" | "onConfirmDelete" | "onCancelDelete"
>;

function ActivityEditDialog({
  editState,
  products,
  activities,
  currentUserName,
  stagesForProduct,
  ownPeriodRanks,
  risks,
  onSave,
  onCancelEdit,
}: ActivityEditDialogProps): JSX.Element {
  // `week` follows the record's physical type so the status controls match
  // its storage.
  return (
    <ItemEditDialog
      key={editState?.seq ?? 0}
      open={editState !== null}
      item={editState?.entry.item ?? null}
      products={products}
      activities={activities}
      week={editState?.entry.week ?? "current"}
      currentUserName={currentUserName}
      stagesForProduct={stagesForProduct}
      ownPeriodRanks={ownPeriodRanks}
      risks={risks}
      onSave={onSave}
      onCancel={onCancelEdit}
    />
  );
}

function ActivityDeleteDialog({
  pendingDelete,
  onConfirmDelete,
  onCancelDelete,
}: Pick<
  UnifiedActivityDialogsProps,
  "pendingDelete" | "onConfirmDelete" | "onCancelDelete"
>): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <ConfirmDeleteDialog
      open={pendingDelete !== null}
      title={t("ed.di")}
      preview={pendingDelete?.item.text ?? ""}
      subtitle={pendingDelete ? t("ed.fp", { name: pendingDelete.item.productName }) : undefined}
      onConfirm={onConfirmDelete}
      onCancel={onCancelDelete}
    />
  );
}

export function UnifiedActivityDialogs({
  pendingDelete,
  onConfirmDelete,
  onCancelDelete,
  ...editing
}: UnifiedActivityDialogsProps): JSX.Element {
  return (
    <>
      <ActivityEditDialog {...editing} />
      <ActivityDeleteDialog
        pendingDelete={pendingDelete}
        onConfirmDelete={onConfirmDelete}
        onCancelDelete={onCancelDelete}
      />
    </>
  );
}
