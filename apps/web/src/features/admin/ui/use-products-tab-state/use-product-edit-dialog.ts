"use client";

import { type Dispatch, type RefObject, type SetStateAction, useRef, useState } from "react";

import type { AdminProductView } from "../../model/admin-types/admin-types";
import {
  EMPTY_PRODUCT_FORM,
  formFromProduct,
  type ProductFormData,
} from "../../model/admin-types/product-form";

interface ProductEditDialogState {
  readonly showDialog: boolean;
  readonly editingProduct: AdminProductView | null;
  readonly form: ProductFormData;
  readonly setForm: Dispatch<SetStateAction<ProductFormData>>;
  readonly reloadKey: number;
  readonly closeDialog: () => void;
  readonly applyFreshProduct: (product: AdminProductView) => void;
  readonly openAdd: () => void;
  readonly openEdit: (product: AdminProductView) => void;
}

function productOpeners(
  setEditingProduct: Dispatch<SetStateAction<AdminProductView | null>>,
  setForm: Dispatch<SetStateAction<ProductFormData>>,
  setShowDialog: Dispatch<SetStateAction<boolean>>,
) {
  return {
    openAdd: () => {
      setEditingProduct(null);
      // No silent owner preselection: the admin chooses the lead explicitly,
      // and the save gate blocks an unselected owner from submitting.
      setForm({ ...EMPTY_PRODUCT_FORM });
      setShowDialog(true);
    },
    openEdit: (product: AdminProductView) => {
      setEditingProduct(product);
      setForm(formFromProduct(product));
      setShowDialog(true);
    },
  };
}

export function useProductEditDialog(): ProductEditDialogState {
  const [showDialog, setShowDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductView | null>(null);
  const [form, setForm] = useState<ProductFormData>(EMPTY_PRODUCT_FORM);
  const [reloadKey, setReloadKey] = useState(0);
  return {
    showDialog,
    editingProduct,
    form,
    setForm,
    reloadKey,
    closeDialog: () => {
      setShowDialog(false);
    },
    applyFreshProduct: (product: AdminProductView) => {
      setEditingProduct(product);
      setForm(formFromProduct(product));
      setReloadKey((key) => key + 1);
    },
    ...productOpeners(setEditingProduct, setForm, setShowDialog),
  };
}

interface ProductArchiveState {
  readonly pendingArchive: AdminProductView | null;
  readonly archiveTriggerRef: RefObject<HTMLElement | null>;
  readonly openArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => void;
  readonly closeArchive: () => void;
  readonly confirmArchive: () => void;
}

export function useProductArchive({
  archiveProduct,
  resetArchive,
}: {
  readonly archiveProduct: (product: AdminProductView, close: () => void) => void;
  readonly resetArchive: () => void;
}): ProductArchiveState {
  const [pendingArchive, setPendingArchive] = useState<AdminProductView | null>(null);
  const archiveTriggerRef = useRef<HTMLElement | null>(null);
  return {
    pendingArchive,
    archiveTriggerRef,
    openArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => {
      resetArchive();
      archiveTriggerRef.current = trigger ?? null;
      setPendingArchive(product);
    },
    closeArchive: () => {
      setPendingArchive(null);
    },
    confirmArchive: () => {
      if (!pendingArchive) return;
      archiveProduct(pendingArchive, () => {
        setPendingArchive(null);
      });
    },
  };
}
