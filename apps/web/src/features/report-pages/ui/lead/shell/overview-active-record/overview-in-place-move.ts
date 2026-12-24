import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type {
  DraftPatch,
  StatusOverviewEditTarget,
  StatusOverviewItem,
} from "../../../../../report-sections";
import {
  buildConfirmCarriedItemPatch,
  buildMoveItemPatch,
  buildNextWeekPlanAcknowledgementPatch,
  isSavedNextWeekPlan,
  sectionToDraftPayload,
} from "../../../../../report-sections";
import {
  buildStatusOverviewItemPatch,
  findEditableItem,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type ItemRow = ReportSectionReadModel["items"][number];

export type WhenIdle = (action: (ready: ReadyEditor) => void) => void;

const UNDO_TIMEOUT_MS = 8000;

const moveMessage = (target: "current" | "next", locale: AppLocale): string =>
  createTranslatorFor(
    locale,
    "leadErrors",
  )(target === "next" ? "overview.movedToNextShort" : "overview.movedToThisShort");

// Move to next week on a Current occurrence whose saved next step already plans
// that week only acknowledges the plan: the record, its result and its
// commitment stay put, and the ordinary draft save carries the acknowledgement.
function acknowledgeSavedNextWeekPlan({
  whenIdle,
  section,
  item,
  target,
  locale,
}: {
  readonly whenIdle: WhenIdle;
  readonly section: ReportSectionReadModel;
  readonly item: StatusOverviewItem;
  readonly target: "current" | "next";
  readonly locale: AppLocale;
}): boolean {
  const t = createTranslatorFor(locale, "leadErrors");
  const recordId = item.recordId;
  if (target !== "next" || recordId === null) return false;
  if (!isSavedNextWeekPlan(section, recordId)) return false;
  whenIdle((ready) => {
    // The draft may have changed while an outcome command held the editor, so
    // the acknowledgement is re-derived from the latest section.
    const patch = buildNextWeekPlanAcknowledgementPatch(ready.draft.section, recordId);
    if (patch === null) {
      toast.error(t("overview.ackUnavailable"));
      return;
    }
    ready.draft.apply(patch);
    toast.success(createTranslatorFor(locale, "leadHeader")("toasts.alreadyPlanned"));
  });
  return true;
}

interface MoveWithoutEditorArgs {
  readonly whenIdle: WhenIdle;
  readonly focusMoved: (identity: string | null) => void;
  readonly section: ReportSectionReadModel;
  readonly item: StatusOverviewItem;
  readonly target: "current" | "next";
  readonly locale?: AppLocale | undefined;
}

// What an author edits and the draft save writes, in the save payload's shape.
// The row id and stableId are left out (a save may re-issue the id, and the row
// was already matched by identity), as are server-only fields such as comments
// and outcome history that the save echo fills in for a new row.
function savedFields(section: ReportSectionReadModel, row: ItemRow): string {
  const [payload] = sectionToDraftPayload({ ...section, items: [row] }).items;
  return JSON.stringify(
    Object.entries(payload ?? {}).filter(([key]) => key !== "id" && key !== "stableId"),
  );
}

function sameOccurrence(section: ReportSectionReadModel, a: ItemRow, b: ItemRow): boolean {
  return savedFields(section, a) === savedFields(section, b);
}

// The row a patch leaves in the draft, computed from the section the patch was
// built on: the editor handle's section is fixed when the action starts.
function rowAfterPatch(section: ReportSectionReadModel, patch: DraftPatch): ItemRow | null {
  if (patch.kind !== "item-patch") return null;
  const row = section.items.find((candidate) => candidate.id === patch.itemId);
  return row ? { ...row, ...patch.patch } : null;
}

interface MoveContext {
  readonly whenIdle: WhenIdle;
  readonly focusMoved: (identity: string | null) => void;
  readonly item: StatusOverviewItem;
  readonly locale: AppLocale;
}

interface UndoMove extends MoveContext {
  readonly movedRow: ItemRow | null;
  readonly movedTo: "current" | "next";
  readonly backTo: "current" | "next";
}

// A draft save may re-issue row ids between the move and the Undo, so the
// occurrence is found again by its stable identity in the week it moved to.
// An occurrence edited after the move no longer matches the moved snapshot,
// so the reverse move is refused rather than undoing those edits' week.
function reverseMovePatch(
  section: ReportSectionReadModel,
  recordId: string,
  { item, movedRow, movedTo, backTo }: UndoMove,
): DraftPatch | null {
  const current =
    section.items.find((row) => row.id === recordId) ??
    section.items.find(
      (row) => item.stableId != null && row.stableId === item.stableId && row.type === movedTo,
    );
  if (current?.id === undefined || movedRow === null) return null;
  if (!sameOccurrence(section, current, movedRow)) return null;
  return buildMoveItemPatch(section, current.id, backTo);
}

function applyUndo(ready: ReadyEditor, recordId: string, undo: UndoMove): void {
  const { whenIdle, focusMoved, item, movedTo, backTo, locale } = undo;
  const t = createTranslatorFor(locale, "leadErrors");
  const draftBefore = ready.draft.section;
  const patch = reverseMovePatch(draftBefore, recordId, undo);
  if (patch === null) {
    toast.error(t("overview.undoUnavailable"));
    return;
  }
  ready.draft.apply(patch);
  focusMoved(item.stableId ?? null);
  announceMove({
    whenIdle,
    focusMoved,
    item,
    movedRow: rowAfterPatch(draftBefore, patch),
    movedFrom: movedTo,
    movedTo: backTo,
    locale,
    message: t("overview.moveUndone"),
  });
}

// Undo issues the reverse move through the same draft write. A refusal — the
// occurrence was moved, edited or saved elsewhere in between — reports the
// failure and leaves the server state untouched.
function undoWeekMove(undo: UndoMove): void {
  const t = createTranslatorFor(undo.locale, "leadErrors");
  const recordId = undo.item.recordId;
  if (recordId === null) {
    toast.error(t("overview.undoUnavailable"));
    return;
  }
  undo.whenIdle((ready) => {
    applyUndo(ready, recordId, undo);
  });
}

interface MoveAnnouncement extends MoveContext {
  readonly movedRow: ItemRow | null;
  readonly movedFrom: "current" | "next";
  readonly movedTo: "current" | "next";
  readonly message?: string;
}

// The move confirmation lives in the existing toast channel and offers the
// reverse move for the same ~8 s window other actions get. The moved row
// snapshot lets Undo detect that the occurrence changed in the meantime.
function announceMove({
  whenIdle,
  focusMoved,
  item,
  movedRow,
  movedFrom,
  movedTo,
  locale,
  message = moveMessage(movedTo, locale),
}: MoveAnnouncement): void {
  const t = createTranslatorFor(locale, "leadErrors");
  toast.success(message, {
    duration: UNDO_TIMEOUT_MS,
    action: {
      label: t("overview.undoLabel"),
      onClick: () => {
        undoWeekMove({
          whenIdle,
          focusMoved,
          item,
          movedRow,
          movedTo,
          backTo: movedFrom,
          locale,
        });
      },
    },
  });
}

interface DirectMove extends MoveContext {
  readonly recordId: string;
  readonly target: "current" | "next";
}

function applyMove(ready: ReadyEditor, move: DirectMove): void {
  const { whenIdle, focusMoved, item, recordId, target, locale } = move;
  // The draft may have changed while an outcome command held the editor.
  const draftBefore = ready.draft.section;
  const patch = buildMoveItemPatch(draftBefore, recordId, target);
  if (patch === null) {
    toast.error(createTranslatorFor(locale, "leadErrors")("overview.moveUnavailable"));
    return;
  }
  ready.draft.apply(patch);
  focusMoved(item.stableId ?? null);
  announceMove({
    whenIdle,
    focusMoved,
    item,
    movedRow: rowAfterPatch(draftBefore, patch),
    movedFrom: item.source === "next" ? "next" : "current",
    movedTo: target,
    locale,
  });
}

// A placement move needs no input: apply the placement patch through the
// ordinary draft save. Null patches (a saved next step, a same-stableId
// occurrence already in the target week, a finished item) keep the canonical
// editor path. The item leaves its lane, so focus follows it once the move
// renders.
function applyDirectMove({
  whenIdle,
  focusMoved,
  section,
  item,
  target,
  locale = "en",
}: MoveWithoutEditorArgs): boolean {
  const recordId = item.recordId;
  if (recordId === null) return false;
  if (buildMoveItemPatch(section, recordId, target) === null) return false;
  whenIdle((ready) => {
    applyMove(ready, { whenIdle, focusMoved, item, recordId, target, locale });
  });
  return true;
}

// Both in-place moves finish without the editor; true means one handled it.
export function moveWithoutEditor(args: MoveWithoutEditorArgs): boolean {
  const { whenIdle, section, item, target } = args;
  const locale = args.locale ?? "en";
  return (
    acknowledgeSavedNextWeekPlan({ whenIdle, section, item, target, locale }) ||
    applyDirectMove(args)
  );
}

// The inline text editor commits only the description: the week-items patch
// rebuilds the item with its stored progress, placement and stableId, and —
// like a canonical dialog save of the same item — clears the carry marker of
// a still-unconfirmed Current item. A no-op or blank commit writes nothing.
export function applyItemTextEdit(
  whenIdle: WhenIdle,
  target: StatusOverviewEditTarget,
  text: string,
): void {
  if (target.focusNextStep === true) return;
  whenIdle((ready) => {
    const draftItem = findEditableItem(ready, target);
    if (!draftItem) return;
    const { viewModel } = ready.view;
    const patch = buildStatusOverviewItemPatch(target, viewModel.ownCurrentWeekItems, {
      nextItems: viewModel.ownNextWeekItems,
      updatedItem: { ...draftItem, text },
    });
    if (draftItem.text !== text && patch) ready.draft.apply(patch);
    const confirm = buildConfirmCarriedItemPatch(ready.draft.section, draftItem.id);
    if (confirm) ready.draft.apply(confirm);
  });
}

// A running outcome command locks the draft: apply right after it.
export function applyCarriedConfirmation(whenIdle: WhenIdle, item: StatusOverviewItem): void {
  const recordId = item.recordId;
  if (!recordId) return;
  whenIdle((ready) => {
    const patch = buildConfirmCarriedItemPatch(ready.draft.section, recordId);
    if (patch) ready.draft.apply(patch);
  });
}
