import { type ReportSectionReadModel, UNDO_REVIEW_COMMENTS_MESSAGE } from "@weeklyreport/shared";

import { sectionToDraftPayload } from "../../../../../report-sections";
import { focusCompletionIssue } from "../../chrome/overview-completion-focus/overview-completion-focus";

type UndoWeek = "current" | "next";

export interface UndoTarget {
  readonly kind: "item" | "risk" | "decision" | "batch";
  readonly stableId: string;
  readonly stableIds?: readonly string[] | undefined;
  readonly week?: UndoWeek | undefined;
}
export function undoFailureMessage(error: unknown): string {
  return error instanceof Error && error.message === UNDO_REVIEW_COMMENTS_MESSAGE
    ? UNDO_REVIEW_COMMENTS_MESSAGE
    : "Undo was not confirmed.";
}

export function undoRefusal(state: {
  deletion?: boolean | undefined;
  ownEditor?: boolean;
  occupied?: UndoWeek | undefined;
  saving: boolean;
  editing: boolean;
  reply: boolean;
  changed: boolean;
}): string | null {
  if (state.saving) return "Still saving. Try Undo in a moment.";
  const wording = state.deletion === false ? itemRefusals : deletedRefusals;
  if (state.editing) return state.ownEditor ? wording.editing : deletedRefusals.editing;
  if (state.reply) return wording.reply;
  if (state.occupied)
    return `Can’t undo: ${state.occupied === "current" ? "This week" : "Next week"} already has this item.`;
  if (state.changed) return wording.changed;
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

const deletedRefusals = {
  editing: "Can’t undo while a form is open. Save or cancel it first.",
  reply: "Can’t undo while its discussion has an unsent reply. Send or clear it first.",
  changed: "Can’t undo: this work changed after that.",
};
const itemRefusals = {
  editing: "Can’t undo while this item is being edited. Save or cancel first.",
  reply: "Can’t undo while a reply is being written in its discussion. Send or clear it first.",
  changed: "Can’t undo: this item changed after that.",
};

export function undoDestinationAction(
  week: UndoWeek | undefined,
  target: UndoTarget,
  inScope: () => boolean,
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
  return { cancel: { label: "Show", onClick: show } };
}
