import type { Dispatch, RefObject, SetStateAction } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { matchesShortcut } from "../../../../shared/lib/keyboard/shortcut-registry";
import type {
  ParentActivityOption,
  RecordParent,
} from "../../model/lead-submit-readiness/record-parent";
import type { ItemStatus, KanbanItem, Product } from "../../model/status-overview-next-step/types";
import {
  buildActivityItemSave,
  buildProductItemSave,
  collectItemErrors,
  collectItemStatusErrors,
  firstInvalidControl,
  resolveSaveProduct,
} from "../item-card-status-icons/item-edit-dialog-helpers";
import type { ItemEditErrors } from "./use-item-edit-form-state";

interface UseItemEditSaveArgs {
  readonly item: KanbanItem | null;
  readonly week: "current" | "next";
  readonly contextualCreateValidation: boolean;
  readonly initial: KanbanItem;
  readonly products: readonly Product[];
  readonly currentUserName?: string | undefined;
  readonly dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  readonly text: string;
  readonly nextStepText: string;
  readonly status: ItemStatus;
  readonly pausedReason: string;
  readonly priorityRank: number | null;
  readonly parent: RecordParent;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly isActivityParent: boolean;
  readonly isDeadEnd: boolean;
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  readonly setParent: Dispatch<SetStateAction<RecordParent>>;
  readonly setStageNames: Dispatch<SetStateAction<string[]>>;
  readonly setErrors: Dispatch<SetStateAction<ItemEditErrors>>;
  readonly onSave: (next: KanbanItem) => void;
  readonly onSaveAndAddAnother?: ((next: KanbanItem) => void) | undefined;
}

interface TrimmedSaveText {
  readonly trimmed: string;
  readonly trimmedNextStepText: string;
  readonly trimmedPausedReason: string;
}

function collectSaveErrors(
  args: UseItemEditSaveArgs,
  text: TrimmedSaveText,
  locale: ReturnType<typeof useAppLocale>,
  t: AppTranslator<"leadOverview">,
): ItemEditErrors {
  const errors = collectItemErrors({
    trimmed: text.trimmed,
    isActivityParent: args.isActivityParent,
    availableStages: args.availableStages,
    effectiveStageNames: args.effectiveStageNames,
    locale,
  });
  return {
    ...errors,
    ...(args.contextualCreateValidation &&
    (args.parent.kind === "unresolved" ||
      (args.parent.kind === "activity" && !args.selectedActivity) ||
      (args.parent.kind === "product" &&
        !args.products.some(
          (product) => product.id === (args.parent.kind === "product" ? args.parent.id : undefined),
        )))
      ? { parent: t("ed.pn") }
      : {}),
    ...(args.contextualCreateValidation &&
    args.parent.kind === "product" &&
    (args.availableStages.length === 0 ||
      args.effectiveStageNames.some((stage) => !args.availableStages.includes(stage)))
      ? { stageNames: t("ed.se") }
      : {}),
    ...collectItemStatusErrors({
      status: args.status,
      // Existing item placement is decided by the caller's movement guard.
      // Deliver its next step intact rather than preempting that guard.
      week: args.item === null ? args.week : undefined,
      trimmedNextStepText: text.trimmedNextStepText,
      trimmedPausedReason: text.trimmedPausedReason,
      locale,
    }),
  };
}

// `null` when no product can be resolved for a product-parented item; the caller
// reports that as a field error rather than saving.
function buildSavePayload(args: UseItemEditSaveArgs, text: TrimmedSaveText): KanbanItem | null {
  const common = {
    item: args.item,
    stableId: args.initial.stableId,
    tag: args.initial.tag,
    trimmed: text.trimmed,
    status: args.status,
    currentUserName: args.currentUserName,
    priorityRank: args.priorityRank,
    trimmedNextStepText: text.trimmedNextStepText,
    trimmedPausedReason: text.trimmedPausedReason,
  };
  if (args.parent.kind === "activity") {
    return buildActivityItemSave({
      ...common,
      selectedActivity: args.selectedActivity,
      initial: args.initial,
      activityId: args.parent.id,
    });
  }
  if (args.parent.kind === "unresolved") return null;
  const product = resolveSaveProduct(args.products, args.item, args.parent.id);
  return product
    ? buildProductItemSave({
        ...common,
        product,
        effectiveStageNames: args.effectiveStageNames,
      })
    : null;
}

export function useItemEditSave(args: UseItemEditSaveArgs): {
  setParentAndStages: (nextParent: RecordParent) => void;
  handleSave: () => void;
  handleSaveAndAddAnother: (() => void) | undefined;
  handleKeyDown: (e: React.KeyboardEvent) => void;
} {
  const locale = useAppLocale();
  const t = useTranslations("leadOverview");
  function setParentAndStages(nextParent: RecordParent) {
    args.setParent(nextParent);
    // Clear stages on parent switch — never default to all owned stages.
    args.setStageNames([]);
    args.setErrors((previous) => ({
      ...previous,
      parent: undefined,
      stageNames: undefined,
    }));
  }

  function executeSave(deliver: (next: KanbanItem) => void) {
    // Dead-end: never save empty stageNames or show the unsatisfiable stage error.
    if (args.isDeadEnd && !args.contextualCreateValidation) return;
    const text: TrimmedSaveText = {
      trimmed: args.text.trim(),
      trimmedNextStepText: args.nextStepText.trim(),
      trimmedPausedReason: args.pausedReason.trim(),
    };
    const errors = collectSaveErrors(args, text, locale, t);
    if (Object.keys(errors).length > 0) {
      args.setErrors(errors);
      // Focus first invalid control so errors are discoverable by keyboard/AT.
      const invalidControl = firstInvalidControl(errors, args.dialogSurfaceRef.current);
      if (invalidControl) invalidControl.focus();
      else {
        queueMicrotask(() => {
          firstInvalidControl(errors, args.dialogSurfaceRef.current)?.focus();
        });
      }
      return;
    }
    const payload = buildSavePayload(args, text);
    if (!payload) {
      const errors = { parent: t("ed.np") };
      args.setErrors(errors);
      const invalidControl = firstInvalidControl(errors, args.dialogSurfaceRef.current);
      if (invalidControl) invalidControl.focus();
      else {
        queueMicrotask(() => {
          firstInvalidControl(errors, args.dialogSurfaceRef.current)?.focus();
        });
      }
      return;
    }
    deliver(payload);
  }

  function handleSave() {
    executeSave(args.onSave);
  }

  const onSaveAndAddAnother = args.onSaveAndAddAnother;
  const handleSaveAndAddAnother = onSaveAndAddAnother
    ? () => {
        executeSave(onSaveAndAddAnother);
      }
    : undefined;

  function handleKeyDown(e: React.KeyboardEvent) {
    if (matchesShortcut(e, "saveAndAdd")) {
      e.preventDefault();
      if (handleSaveAndAddAnother) handleSaveAndAddAnother();
      else handleSave();
      return;
    }
    if (matchesShortcut(e, "saveRecord")) {
      e.preventDefault();
      handleSave();
    }
  }

  return {
    setParentAndStages,
    handleSave,
    handleSaveAndAddAnother,
    handleKeyDown,
  };
}
