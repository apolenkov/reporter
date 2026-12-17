import { type ReportSectionReadModel, UNDO_REVIEW_COMMENTS_MESSAGE } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { sectionToDraftPayload } from "../../../../../report-sections";
import { focusCompletionIssue } from "../../chrome/overview-completion-focus/overview-completion-focus";

type UndoWeek = "current" | "next";

export interface UndoTarget {
  readonly kind: "item" | "risk" | "decision" | "batch";
  readonly stableId: string;
  readonly stableIds?: readonly string[] | undefined;
  readonly week?: UndoWeek | undefined;
}
export function undoFailureMessage(error: unknown, locale: AppLocale = "en"): string {
  return error instanceof Error && error.message === UNDO_REVIEW_COMMENTS_MESSAGE
    ? UNDO_REVIEW_COMMENTS_MESSAGE
    : createTranslatorFor(locale, "leadErrors")("overview.undoNotConfirmed");
}

interface UndoRefusalState {
  readonly deletion?: boolean | undefined;
  readonly ownEditor?: boolean;
  readonly occupied?: UndoWeek | undefined;
  readonly saving: boolean;
  readonly editing: boolean;
  readonly reply: boolean;
  readonly changed: boolean;
}

function editingRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false && state.ownEditor
    ? t("overview.undoItemEditing")
    : t("overview.undoDeletedEditing");
}

function replyRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false ? t("overview.undoItemReply") : t("overview.undoDeletedReply");
}

function changedRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false
    ? t("overview.undoItemChanged")
    : t("overview.undoDeletedChanged");
}

export function undoRefusal(state: UndoRefusalState, locale: AppLocale = "en"): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (state.saving) return t("overview.stillSavingUndo");
  if (state.editing) return editingRefusal(state, t);
  if (state.reply) return replyRefusal(state, t);
  if (state.occupied)
    return t("overview.undoOccupied", {
      week: state.occupied === "current" ? t("overview.weekThis") : t("overview.weekNext"),
    });
  if (state.changed) return changedRefusal(state, t);
  return null;
}
function targetRows(
  payload: ReturnType<typeof sectionToDraftPayload>,
  kind: Exclude<UndoTarget["kind"], "batch">,
) {
  if (kind === "item") return payload.items;
  if (kind === "risk") return payload.risks;
  return payload.decisions;
}

export function workSignature(section: ReportSectionReadModel, target: UndoTarget): string {
  const payload = sectionToDraftPayload(section);
  if (target.kind === "batch") {
    const items = payload.items
      .filter((row) => target.week === undefined || row.type === target.week)
      .map((row) => ({ ...row, id: undefined }))
      .toSorted(
        (left, right) =>
          (left.stableId ?? "").localeCompare(right.stableId ?? "") ||
          left.text.localeCompare(right.text),
      );
    return JSON.stringify(items);
  }
  const rows = targetRows(payload, target.kind);
  const fields = rows
    .filter((row) => row.stableId === target.stableId)
    .map((row) => ({ ...row, id: undefined }));
  const outcomes =
    target.kind === "item"
      ? section.items
          .filter((row) => row.stableId === target.stableId)
          .map((row) => [row.resolution ?? null, row.outcomeHistory ?? []])
      : [];
  return JSON.stringify([fields, outcomes]);
}

export function undoDestinationAction(
  week: UndoWeek | undefined,
  target: UndoTarget,
  inScope: () => boolean,
  locale: AppLocale = "en",
): { cancel?: { label: string; onClick: () => void } } {
  if (!week) return {};
  const selector = `[data-overview-week-tab="${week}"]`;
  const show = () => {
    if (inScope()) focusCompletionIssue(`title:${week}:${target.stableId}`);
  };
  if (!document.querySelector(selector)) {
    show();
    return {};
  }
  return {
    cancel: {
      label: createTranslatorFor(locale, "leadErrors")("overview.undoShow"),
      onClick: show,
    },
  };
}
