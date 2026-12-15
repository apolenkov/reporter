import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useRef, useState, useSyncExternalStore } from "react";

import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import type { KanbanItem } from "../../model/status-overview-next-step/types";
import {
  createItemEditDraftStore,
  type ItemEditDraftFields,
  type ItemEditDraftSeed,
  type ItemEditDraftSetters,
  type ItemEditDraftStore,
} from "../item-edit-dialog/item-edit-draft-store";

export interface ItemEditErrors {
  text?: string | undefined;
  nextStepText?: string | undefined;
  parent?: string | undefined;
  stageNames?: string | undefined;
  pausedReason?: string | undefined;
}

export interface ItemEditDiscardBaseline {
  readonly week: "current" | "next";
  readonly fields: ItemEditDraftFields;
}

interface UseItemEditFormStateArgs extends ItemEditDraftSeed {
  readonly presentation?: "dialog" | "inline" | undefined;
  readonly draftStore?: ItemEditDraftStore | undefined;
  readonly discardBaseline?: ItemEditDiscardBaseline | undefined;
  readonly onCancel: () => void;
  readonly isPending?: boolean | undefined;
}

export interface ItemEditFormState extends ItemEditDraftFields, ItemEditDraftSetters {
  readonly errors: ItemEditErrors;
  readonly setErrors: Dispatch<SetStateAction<ItemEditErrors>>;
  readonly isCreate: boolean;
  readonly initial: KanbanItem;
  readonly dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  readonly dirty: boolean;
  readonly requestClose: () => void;
  readonly discardDialog: ReactNode;
}

export function useItemEditFormState(args: UseItemEditFormStateArgs): ItemEditFormState {
  const [store] = useState(() => args.draftStore ?? createItemEditDraftStore(args));
  const fields = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [errors, setErrors] = useState<ItemEditErrors>({});
  const dialogSurfaceRef = useRef<HTMLDivElement>(null);
  const isDialog = (args.presentation ?? "dialog") === "dialog";
  // Make the subscribed snapshot an explicit dependency for React Compiler.
  const dirty = store.isDirty(fields);
  const discardBaseline = args.discardBaseline;
  const { requestClose, discardDialog } = useDiscardGuard(
    discardBaseline
      ? discardBaseline.week !== args.week || store.isDirty(fields, discardBaseline.fields)
      : dirty,
    args.onCancel,
    args.isPending,
  );
  useDialogFocus({
    open: isDialog,
    onClose: requestClose,
    containerRef: dialogSurfaceRef,
  });
  return {
    isCreate: store.isCreate,
    initial: store.initial,
    dialogSurfaceRef,
    dirty,
    requestClose,
    discardDialog,
    ...fields,
    ...store.setters,
    errors,
    setErrors,
  };
}
