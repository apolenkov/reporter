import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale } from "../../../../i18n/provider";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { useDraftStageMemory } from "../draft-stage-memory-context";
import { deriveItemEditFields } from "../item-card-status-icons/item-edit-dialog-derive";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import { buildItemEditHandle, type ItemEditDialogHandle } from "./item-edit-dialog-handle";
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

// A record dialog reads the open draft's stage memory; outside a lead-form
// draft there is none, so the selector keeps its empty/sole-stage defaults.
function useDialogFormState(args: UseItemEditDialogArgs): ItemEditFormState {
  const stageMemory = useDraftStageMemory();
  return useItemEditFormState({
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
}

interface DialogSaveSources {
  readonly args: UseItemEditDialogArgs;
  readonly formState: ItemEditFormState;
  readonly derived: ReturnType<typeof deriveItemEditFields>;
}

function useDialogSave({ args, formState, derived }: DialogSaveSources) {
  return useItemEditSave({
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
}

function derivedFields(
  args: UseItemEditDialogArgs,
  formState: ItemEditFormState,
  locale: AppLocale,
) {
  return deriveItemEditFields({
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
}

export function useItemEditDialog(args: UseItemEditDialogArgs): ItemEditDialogHandle {
  const locale = useAppLocale();
  const formState = useDialogFormState(args);
  // Only the inline composer can strand unsaved input on a page it leaves, and
  // a pristine composer has nothing to lose, so it prompts only while dirty.
  // A draft store handed in from outside outlives the page it is edited on.
  const unloadGuardDialog = useInlineEditUnloadGuard(
    args.presentation === "inline" && formState.dirty,
    { keptInApp: args.draftStore !== undefined },
  );
  const derived = derivedFields(args, formState, locale);
  const save = useDialogSave({ args, formState, derived });
  return buildItemEditHandle({
    formState,
    derived,
    save,
    week: args.item === null ? args.week : undefined,
    locale,
    unloadGuardDialog,
  });
}
