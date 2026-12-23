import type { ReactNode, RefObject, SetStateAction } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale } from "../../../../i18n/provider";
import type { ItemStatus } from "../../model/item-status/item-status";
import type {
  ParentActivityOption,
  RecordParent,
} from "../../model/lead-submit-readiness/record-parent";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { useDraftStageMemory } from "../draft-stage-memory-context";
import { deriveItemEditFields } from "../item-card-status-icons/item-edit-dialog-derive";
import {
  collectItemStatusErrors,
  type StatusSlot,
} from "../item-card-status-icons/item-edit-dialog-helpers";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import { useInlineEditUnloadGuard } from "./use-inline-edit-unload-guard";
import {
  type ItemEditDiscardBaseline,
  type ItemEditFormState,
  useItemEditFormState,
} from "./use-item-edit-form-state";
import { useItemEditSave } from "./use-item-edit-save";

interface UseItemEditDialogArgs {
  readonly presentation?: "dialog" | "inline" | undefined;
  readonly contextualCreateValidation?: boolean | undefined;
  readonly draftStore?: ItemEditDraftStore | undefined;
  readonly discardBaseline?: ItemEditDiscardBaseline | undefined;
  readonly item: KanbanItem | null;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly week: "current" | "next";
  readonly currentUserName?: string | undefined;
  readonly defaultProductId?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks?: readonly number[] | undefined;
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly onSave: (next: KanbanItem) => void;
  readonly onSaveAndAddAnother?: ((next: KanbanItem) => void) | undefined;
  readonly onCancel: () => void;
  readonly isPending?: boolean | undefined;
}

type ItemEditDerived = ReturnType<typeof deriveItemEditFields>;
type ItemEditSave = ReturnType<typeof useItemEditSave>;

interface ItemEditDialogHandle {
  readonly dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  readonly requestClose: () => void;
  readonly discardDialog: ReactNode;
  readonly unloadGuardDialog: ReactNode;
  readonly headerVerb: string;
  readonly parentName: string;
  readonly text: string;
  readonly onTextChange: (v: string) => void;
  readonly textError: string | undefined;
  readonly nextStepText: string;
  readonly nextStepTextError: string | undefined;
  readonly onNextStepTextChange: (v: string) => void;
  readonly priorityRank: number | null;
  readonly onPriorityRankChange: (value: SetStateAction<number | null>) => void;
  readonly rankOptions: number[];
  readonly takenRanks: ReadonlySet<number>;
  readonly parent: RecordParent;
  readonly parentError: string | undefined;
  readonly onParentChange: (nextParent: RecordParent) => void;
  readonly isActivityParent: boolean;
  readonly stageNames: string[];
  readonly availableStages: readonly string[];
  readonly isDeadEnd: boolean;
  readonly stageError: string | undefined;
  readonly onStageChange: (nextStages: string[]) => void;
  readonly statusSlot: StatusSlot;
  readonly status: ItemStatus;
  readonly onStatusSelect: (next: ItemStatus) => void;
  readonly pausedReason: string;
  readonly pausedReasonError: string | undefined;
  readonly onPausedReasonChange: (next: string) => void;
  readonly handleSave: () => void;
  readonly handleSaveAndAddAnother: (() => void) | undefined;
  readonly handleKeyDown: (e: React.KeyboardEvent) => void;
}

// The dialog's whole surface. Every editable field clears its own validation
// error on change, so a corrected field stops complaining before save.
function buildItemEditHandle({
  formState,
  derived,
  save,
  week,
  locale,
  unloadGuardDialog,
}: {
  readonly formState: ItemEditFormState;
  readonly derived: ItemEditDerived;
  readonly save: ItemEditSave;
  readonly week: "current" | "next" | undefined;
  readonly locale: AppLocale;
  readonly unloadGuardDialog: ReactNode;
}): ItemEditDialogHandle {
  return {
    dialogSurfaceRef: formState.dialogSurfaceRef,
    requestClose: formState.requestClose,
    discardDialog: formState.discardDialog,
    unloadGuardDialog,
    headerVerb: derived.headerVerb,
    parentName: derived.parentName,
    text: formState.text,
    onTextChange: (v: string) => {
      formState.setText(v);
      formState.setErrors((prev) => ({ ...prev, text: undefined }));
    },
    textError: formState.errors.text,
    nextStepText: formState.nextStepText,
    nextStepTextError: formState.errors.nextStepText,
    onNextStepTextChange: (v: string) => {
      formState.setNextStepText(v);
      formState.setErrors((prev) => ({ ...prev, nextStepText: undefined }));
    },
    priorityRank: formState.priorityRank,
    onPriorityRankChange: formState.setPriorityRank,
    rankOptions: derived.rankOptions,
    takenRanks: derived.takenRanks,
    parent: formState.parent,
    parentError: formState.errors.parent,
    onParentChange: save.setParentAndStages,
    isActivityParent: derived.isActivityParent,
    stageNames: formState.stageNames,
    availableStages: derived.availableStages,
    isDeadEnd: derived.isDeadEnd,
    stageError: formState.errors.stageNames,
    onStageChange: (nextStages: string[]) => {
      formState.setStageNames(nextStages);
      formState.setErrors((prev) => ({ ...prev, stageNames: undefined }));
    },
    statusSlot: derived.statusSlot,
    status: formState.status,
    onStatusSelect: (next: typeof formState.status) => {
      formState.setStatus(next);
      const errors = collectItemStatusErrors({
        status: next,
        week,
        trimmedNextStepText: formState.nextStepText.trim(),
        trimmedPausedReason: formState.pausedReason.trim(),
        locale,
      });
      formState.setErrors((previous) => ({
        ...previous,
        ...(previous.nextStepText === undefined ? {} : { nextStepText: errors.nextStepText }),
        ...(previous.pausedReason === undefined ? {} : { pausedReason: errors.pausedReason }),
      }));
    },
    pausedReason: formState.pausedReason,
    pausedReasonError: formState.errors.pausedReason,
    onPausedReasonChange: (next: string) => {
      formState.setPausedReason(next);
      formState.setErrors((prev) => ({ ...prev, pausedReason: undefined }));
    },
    handleSave: save.handleSave,
    handleSaveAndAddAnother: save.handleSaveAndAddAnother,
    handleKeyDown: save.handleKeyDown,
  };
}

export function useItemEditDialog(args: UseItemEditDialogArgs): ItemEditDialogHandle {
  const locale = useAppLocale();
  // A record dialog reads the open draft's stage memory; outside a lead-form
  // draft there is none, so the selector keeps its empty/sole-stage defaults.
  const stageMemory = useDraftStageMemory();
  const formState = useItemEditFormState({
    item: args.item,
    products: args.products,
    activities: args.activities,
    week: args.week,
    currentUserName: args.currentUserName,
    defaultProductId: args.defaultProductId,
    defaultActivityId: args.defaultActivityId,
    onCancel: args.onCancel,
    isPending: args.isPending,
    draftStore: args.draftStore,
    discardBaseline: args.discardBaseline,
    stageMemory: stageMemory ?? undefined,
    stagesForProduct: args.stagesForProduct,
  });
  // Only the inline composer can strand unsaved input on a page it leaves, and
  // a pristine composer has nothing to lose, so it prompts only while dirty.
  // A draft store handed in from outside outlives the page it is edited on.
  const unloadGuardDialog = useInlineEditUnloadGuard(
    args.presentation === "inline" && formState.dirty,
    { keptInApp: args.draftStore !== undefined },
  );

  const derived = deriveItemEditFields({
    locale,
    isCreate: formState.isCreate,
    item: args.item,
    initial: formState.initial,
    parent: formState.parent,
    products: args.products,
    activities: args.activities,
    stageNames: formState.stageNames,
    stagesForProduct: args.stagesForProduct,
    ownPeriodRanks: args.ownPeriodRanks,
    status: formState.status,
    risks: args.risks,
  });

  const save = useItemEditSave({
    item: args.item,
    week: args.week,
    contextualCreateValidation: args.item === null && args.contextualCreateValidation === true,
    initial: formState.initial,
    products: args.products,
    currentUserName: args.currentUserName,
    dialogSurfaceRef: formState.dialogSurfaceRef,
    text: formState.text,
    nextStepText: formState.nextStepText,
    status: formState.status,
    pausedReason: formState.pausedReason,
    priorityRank: formState.priorityRank,
    parent: formState.parent,
    selectedActivity: derived.selectedActivity,
    isActivityParent: derived.isActivityParent,
    isDeadEnd: derived.isDeadEnd,
    availableStages: derived.availableStages,
    effectiveStageNames: derived.effectiveStageNames,
    setParent: formState.setParent,
    setStageNames: formState.setStageNames,
    setErrors: formState.setErrors,
    onSave: args.onSave,
    onSaveAndAddAnother: formState.isCreate ? args.onSaveAndAddAnother : undefined,
  });

  return buildItemEditHandle({
    formState,
    derived,
    save,
    week: args.item === null ? args.week : undefined,
    locale,
    unloadGuardDialog,
  });
}
