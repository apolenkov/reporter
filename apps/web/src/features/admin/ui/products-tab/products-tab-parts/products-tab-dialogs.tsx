"use client";

import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ProductEditDialog } from "../../jobs-tab/product-edit-dialog";
import type { useProductsTabState } from "../../use-products-tab-state/use-products-tab-state";

type ProductsTabState = ReturnType<typeof useProductsTabState>;

interface ProductsTabDialogsProps {
  readonly state: ProductsTabState;
}

export function ProductsTabDialogs({ state }: ProductsTabDialogsProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <>
      <ProductEditDialogSlot state={state} />
      <ProductArchiveDialog state={state} t={t} />
    </>
  );
}

interface ProductEditDialogSlotProps {
  readonly state: ProductsTabState;
}

function ProductEditDialogSlot({ state }: ProductEditDialogSlotProps) {
  return (
    state.showDialog && (
      <ProductEditDialog
        key={state.reloadKey}
        editingProduct={state.editingProduct}
        duplicateName={state.duplicateName}
        form={state.form}
        onFormChange={state.setForm}
        leads={state.leads}
        retainedOwner={state.retainedOwner}
        leadProductCount={state.leadProductCount}
        canSave={state.canSave}
        isSaving={state.isSaving}
        failure={state.saveFailure}
        recordChanged={state.recordChanged}
        onShowLatest={state.showLatest}
        onSave={state.handleSave}
        onClose={state.closeDialog}
      />
    )
  );
}

interface ProductArchiveDialogProps {
  readonly state: ProductsTabState;
  readonly t: AppTranslator<"adminCore">;
}

function ProductArchiveDialog({ state, t }: ProductArchiveDialogProps) {
  return (
    <ConfirmDeleteDialog
      open={state.pendingArchive !== null}
      title={t("products.archiveTitle")}
      preview={state.pendingArchive?.name ?? ""}
      subtitle={t("products.archiveSubtitle")}
      consequence={t("products.archiveConsequence")}
      confirmLabel={t("products.archive")}
      pendingLabel={t("products.archiving")}
      isPending={state.isArchiving}
      failure={state.archiveFailure}
      tone="primary"
      reversible
      triggerRef={state.archiveTriggerRef}
      onConfirm={state.confirmArchive}
      onCancel={state.closeArchive}
    />
  );
}
