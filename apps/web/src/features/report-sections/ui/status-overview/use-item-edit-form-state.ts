import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useRef, useState, useSyncExternalStore } from "react";

import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import type { ItemStatus } from "../../model/item-status/item-status";
import type { RecordParent } from "../../model/lead-submit-readiness/record-parent";
import type { KanbanItem } from "../../model/status-overview-next-step/types";
import {
  createItemEditDraftStore,
  type ItemEditDraftSeed,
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
  readonly fields: ReturnType<ItemEditDraftStore["getSnapshot"]>;
}

interface UseItemEditFormStateArgs extends ItemEditDraftSeed {
  readonly presentation?: "dialog" | "inline" | undefined;
  readonly draftStore?: ItemEditDraftStore | undefined;
  readonly discardBaseline?: ItemEditDiscardBaseline | undefined;
  readonly onCancel: () => void;
  readonly isPending?: boolean | undefined;
}

export function useItemEditFormState(args: UseItemEditFormStateArgs): {
  errors: ItemEditErrors;
  setErrors: Dispatch<SetStateAction<ItemEditErrors>>;
  setText: (value: SetStateAction<string>) => void;
  setNextStepText: (value: SetStateAction<string>) => void;
  setStatus: (value: SetStateAction<ItemStatus>) => void;
  setStartingStatus: (value: ItemStatus) => void;
  setPausedReason: (value: SetStateAction<string>) => void;
  setParent: (value: SetStateAction<RecordParent>) => void;
  setPriorityRank: (value: SetStateAction<number | null>) => void;
  setStageNames: (value: SetStateAction<string[]>) => void;
  text: string;
  nextStepText: string;
  status: ItemStatus;
  pausedReason: string;
  parent: RecordParent;
  priorityRank: number | null;
  stageNames: string[];
  isCreate: boolean;
  initial: KanbanItem;
  dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  dirty: boolean;
  requestClose: () => void;
  discardDialog: ReactNode;
} {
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
