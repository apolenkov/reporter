import type { Dispatch, RefObject, SetStateAction } from "react";
import { useContext, useLayoutEffect, useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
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
import {
  isDuplicateEntryText,
  normalizeEntryText,
  weekEntryTextsKey,
} from "../overview-record-context/overview-duplicate-entry-text";
import { OverviewWeekEntryTexts } from "../overview-record-context/overview-record-context";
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
  readonly requiresStages: boolean;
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

interface SaveWording {
  readonly locale: AppLocale;
  readonly t: AppTranslator<"leadOverview">;
}

function isParentMissing({ parent, selectedActivity, products }: UseItemEditSaveArgs): boolean {
  if (parent.kind === "unresolved") return true;
  if (parent.kind === "activity") return !selectedActivity;
  return !products.some((product) => product.id === parent.id);
}

function hasForeignStage(args: UseItemEditSaveArgs) {
  if (!args.requiresStages) return false;
  const { availableStages, effectiveStageNames } = args;
  return (
    availableStages.length === 0 ||
    effectiveStageNames.some((stage) => !availableStages.includes(stage))
  );
}

function contextualErrors(
  args: UseItemEditSaveArgs,
  t: AppTranslator<"leadOverview">,
): ItemEditErrors {
  if (!args.contextualCreateValidation) return {};
  return {
    ...(isParentMissing(args) ? { parent: t("ed.pn") } : {}),
    ...(hasForeignStage(args) ? { stageNames: t("ed.se") } : {}),
  };
}

function collectSaveErrors(
  args: UseItemEditSaveArgs,
  text: TrimmedSaveText,
  { locale, t }: SaveWording,
): ItemEditErrors {
  const errors = collectItemErrors({
    trimmed: text.trimmed,
    isActivityParent: args.parent.kind === "activity",
    availableStages: args.availableStages,
    effectiveStageNames: args.effectiveStageNames,
    locale,
  });
  return {
    ...errors,
    ...contextualErrors(args, t),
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

// Focus first invalid control so errors are discoverable by keyboard/AT.
function rejectSave(args: UseItemEditSaveArgs, errors: ItemEditErrors): void {
  args.setErrors(errors);
  const invalidControl = firstInvalidControl(errors, args.dialogSurfaceRef.current);
  if (invalidControl) invalidControl.focus();
  else {
    queueMicrotask(() => {
      firstInvalidControl(errors, args.dialogSurfaceRef.current)?.focus();
    });
  }
}

interface SaveSession extends SaveWording {
  readonly args: UseItemEditSaveArgs;
  readonly weekEntryTexts: ReadonlyMap<string, readonly string[]> | null;
  readonly addAnyway: RefObject<string | null>;
  readonly latest: RefObject<SaveSession | null>;
  readonly offer: RefObject<symbol | null>;
}

// The create-only identity of a repeated entry: the same text in the same
// parent and week. Edits of an existing record and renders without the
// Overview texts around them are nobody's business here.
function duplicateEntryIdentity(
  { args, weekEntryTexts }: SaveSession,
  text: TrimmedSaveText,
): string | null {
  if (args.item !== null || weekEntryTexts === null) return null;
  if (args.parent.kind === "unresolved") return null;
  const key = weekEntryTextsKey(args.parent.kind, args.parent.id, args.week);
  const existing = weekEntryTexts.get(key);
  if (existing === undefined || !isDuplicateEntryText(text.trimmed, existing)) return null;
  return JSON.stringify([key, normalizeEntryText(text.trimmed)]);
}

function offerDuplicateSave(session: SaveSession, duplicate: string, another: boolean): void {
  const { args, t, addAnyway, offer, latest } = session;
  const id = Symbol();
  offer.current = id;
  toast.warning(t("dp.dup", { week: t(args.week === "current" ? "dp.wc" : "dp.wn") }), {
    duration: 8000,
    action: {
      label: t("dp.anyway"),
      onClick: () => {
        const current = latest.current;
        if (!current || offer.current !== id) return;
        offer.current = null;
        const deliver = another ? current.args.onSaveAndAddAnother : current.args.onSave;
        if (!deliver) return;
        addAnyway.current = duplicate;
        saveThroughDeadEnd(current, deliver);
        addAnyway.current = null;
      },
    },
  });
}

// The typed entry is never lost: the form stays open with its text while the
// toast asks; only the explicit choice writes the repeat. True means held.
function guardDuplicate(session: SaveSession, text: TrimmedSaveText, another: boolean): boolean {
  const { addAnyway } = session;
  const duplicate = duplicateEntryIdentity(session, text);
  if (duplicate === null || addAnyway.current === duplicate) {
    addAnyway.current = null;
    return false;
  }
  offerDuplicateSave(session, duplicate, another);
  return true;
}

// Contextual creation reports an eligibility error even when no stage can be chosen.
function saveThroughDeadEnd(session: SaveSession, deliver: (next: KanbanItem) => void): void {
  const { args } = session;
  if (args.isDeadEnd && !args.contextualCreateValidation) return;
  executeSave(session, deliver);
}

function executeSave(session: SaveSession, deliver: (next: KanbanItem) => void): void {
  const { args, locale, t } = session;
  const { offer } = session;
  offer.current = null;
  const text: TrimmedSaveText = {
    trimmed: args.text.trim(),
    trimmedNextStepText: args.nextStepText.trim(),
    trimmedPausedReason: args.pausedReason.trim(),
  };
  const errors = collectSaveErrors(args, text, { locale, t });
  if (Object.keys(errors).length > 0) {
    rejectSave(args, errors);
    return;
  }
  if (guardDuplicate(session, text, deliver === args.onSaveAndAddAnother)) return;
  const payload = buildSavePayload(args, text);
  if (payload) deliver(payload);
  else rejectSave(args, { parent: t("ed.np") });
}

function resetParent(args: UseItemEditSaveArgs, nextParent: RecordParent): void {
  args.setParent(nextParent);
  // Clear stages on parent switch — never default to all owned stages.
  args.setStageNames([]);
  args.setErrors((previous) => ({
    ...previous,
    parent: undefined,
    stageNames: undefined,
  }));
}

interface SaveActions {
  readonly save: () => void;
  readonly saveAndAdd: (() => void) | undefined;
}

function saveByShortcut(event: React.KeyboardEvent, { save, saveAndAdd }: SaveActions): void {
  if (matchesShortcut(event, "saveAndAdd")) {
    event.preventDefault();
    (saveAndAdd ?? save)();
    return;
  }
  if (matchesShortcut(event, "saveRecord")) {
    event.preventDefault();
    save();
  }
}

interface ItemEditSaveHandle {
  setParentAndStages: (nextParent: RecordParent) => void;
  handleSave: () => void;
  handleSaveAndAddAnother: (() => void) | undefined;
  handleKeyDown: (e: React.KeyboardEvent) => void;
}

function useSaveSession(args: UseItemEditSaveArgs): SaveSession {
  const locale = useAppLocale();
  const t = useTranslations("leadOverview");
  const weekEntryTexts = useContext(OverviewWeekEntryTexts);
  const addAnyway = useRef<string | null>(null);
  const latest = useRef<SaveSession | null>(null);
  const offer = useRef<symbol | null>(null);
  const session: SaveSession = { args, locale, t, weekEntryTexts, addAnyway, latest, offer };
  useLayoutEffect(() => {
    latest.current = session;
    return () => {
      latest.current = null;
    };
  });

  return session;
}
export function useItemEditSave(args: UseItemEditSaveArgs): ItemEditSaveHandle {
  const session = useSaveSession(args);
  const handleSave = () => {
    saveThroughDeadEnd(session, args.onSave);
  };

  const onSaveAndAddAnother = args.onSaveAndAddAnother;
  const handleSaveAndAddAnother = onSaveAndAddAnother
    ? () => {
        saveThroughDeadEnd(session, onSaveAndAddAnother);
      }
    : undefined;

  return {
    setParentAndStages: (nextParent: RecordParent) => {
      resetParent(args, nextParent);
    },
    handleSave,
    handleSaveAndAddAnother,
    handleKeyDown: (event: React.KeyboardEvent) => {
      saveByShortcut(event, { save: handleSave, saveAndAdd: handleSaveAndAddAnother });
    },
  };
}
