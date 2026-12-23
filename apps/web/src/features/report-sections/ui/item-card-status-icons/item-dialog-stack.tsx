"use client";

import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { ItemEditDialog } from "../item-edit-dialog/item-edit-dialog";

export interface ItemDialogStackProps {
  readonly dialogKey: string;
  readonly open: boolean;
  readonly editItem: KanbanItem | null;
  readonly products: readonly Product[];
  readonly activities?: readonly { id: string; name: string }[] | undefined;
  readonly week: "current" | "next";
  readonly currentUserName?: string | undefined;
  readonly createSeedProductId: string | undefined;
  readonly createSeedActivityId: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks?: readonly number[] | undefined;
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly onSave: (next: KanbanItem) => void;
  readonly onCancel: () => void;
  readonly pendingDelete: KanbanItem | null;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
  readonly pauseDialog?: ReactNode;
}

type StackItemEditorProps = Omit<
  ItemDialogStackProps,
  "pendingDelete" | "onConfirmDelete" | "onCancelDelete" | "pauseDialog"
>;

// Every prop not renamed here reaches the editor under the same name.
function StackItemEditor({
  dialogKey,
  editItem,
  createSeedProductId,
  createSeedActivityId,
  ...editor
}: StackItemEditorProps): JSX.Element {
  return (
    <ItemEditDialog
      {...editor}
      key={dialogKey}
      item={editItem}
      defaultProductId={createSeedProductId}
      defaultActivityId={createSeedActivityId}
    />
  );
}

function StackDeleteDialog({
  week,
  pendingDelete,
  onConfirmDelete,
  onCancelDelete,
}: Pick<
  ItemDialogStackProps,
  "week" | "pendingDelete" | "onConfirmDelete" | "onCancelDelete"
>): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <ConfirmDeleteDialog
      open={pendingDelete !== null}
      title={week === "next" ? t("ed.dn") : t("ed.di")}
      preview={pendingDelete?.text ?? ""}
      subtitle={pendingDelete ? t("ed.fp", { name: pendingDelete.productName }) : undefined}
      onConfirm={onConfirmDelete}
      onCancel={onCancelDelete}
    />
  );
}

export function ItemDialogStack({
  pendingDelete,
  onConfirmDelete,
  onCancelDelete,
  pauseDialog,
  ...editor
}: ItemDialogStackProps): JSX.Element {
  return (
    <>
      <StackItemEditor {...editor} />

      <StackDeleteDialog
        week={editor.week}
        pendingDelete={pendingDelete}
        onConfirmDelete={onConfirmDelete}
        onCancelDelete={onCancelDelete}
      />

      {pauseDialog}
    </>
  );
}
