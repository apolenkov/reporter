import type { ReactNode, RefObject, SetStateAction } from "react";

import type { AppLocale } from "../../../../i18n/config";
import type { DelegatedKeyEvent } from "../../../../shared/lib/keyboard/shortcut-registry";
import type { ItemStatus } from "../../model/item-status/item-status";
import type { RecordParent } from "../../model/lead-submit-readiness/record-parent";
import type { deriveItemEditFields } from "../item-card-status-icons/item-edit-dialog-derive";
import {
  collectItemStatusErrors,
  type StatusSlot,
} from "../item-card-status-icons/item-edit-dialog-helpers";
import type { ItemEditFormState } from "./use-item-edit-form-state";
import type { useItemEditSave } from "./use-item-edit-save";

export interface ItemEditDialogHandle {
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
  readonly handleKeyDown: (e: DelegatedKeyEvent) => void;
}

function textFields(formState: ItemEditFormState) {
  return {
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
    pausedReason: formState.pausedReason,
    pausedReasonError: formState.errors.pausedReason,
    onPausedReasonChange: (next: string) => {
      formState.setPausedReason(next);
      formState.setErrors((prev) => ({ ...prev, pausedReason: undefined }));
    },
  };
}

interface HandleSources {
  readonly formState: ItemEditFormState;
  readonly derived: ReturnType<typeof deriveItemEditFields>;
  readonly save: ReturnType<typeof useItemEditSave>;
  readonly week: "current" | "next" | undefined;
  readonly locale: AppLocale;
  readonly unloadGuardDialog: ReactNode;
}

function placementFields({ formState, derived, save }: HandleSources) {
  return {
    headerVerb: derived.headerVerb,
    parentName: derived.parentName,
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
  };
}

function statusFields({ formState, derived, week, locale }: HandleSources) {
  return {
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
  };
}

// The dialog's whole surface. Every editable field clears its own validation
// error on change, so a corrected field stops complaining before save.
export function buildItemEditHandle(sources: HandleSources): ItemEditDialogHandle {
  const { formState, save, unloadGuardDialog } = sources;
  return {
    dialogSurfaceRef: formState.dialogSurfaceRef,
    requestClose: formState.requestClose,
    discardDialog: formState.discardDialog,
    unloadGuardDialog,
    ...textFields(formState),
    ...placementFields(sources),
    ...statusFields(sources),
    handleSave: save.handleSave,
    handleSaveAndAddAnother: save.handleSaveAndAddAnother,
    handleKeyDown: save.handleKeyDown,
  };
}
