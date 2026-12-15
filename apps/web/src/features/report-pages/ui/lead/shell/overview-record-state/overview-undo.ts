import { type ReportSectionReadModel, UNDO_REVIEW_COMMENTS_MESSAGE } from "@weeklyreport/shared";

import { sectionToDraftPayload } from "../../../../../report-sections";
export interface UndoTarget {
  kind: "item" | "risk" | "decision";
  stableId: string;
}
export function undoFailureMessage(error: unknown): string {
  return error instanceof Error && error.message === UNDO_REVIEW_COMMENTS_MESSAGE
    ? UNDO_REVIEW_COMMENTS_MESSAGE
    : "Undo was not confirmed.";
}

export function undoRefusal(state: {
  deletion?: boolean | undefined;
  ownEditor?: boolean;
  occupied?: "current" | "next" | undefined;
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
function targetRows(payload: ReturnType<typeof sectionToDraftPayload>, kind: UndoTarget["kind"]) {
  if (kind === "item") return payload.items;
  if (kind === "risk") return payload.risks;
  return payload.decisions;
}

export function workSignature(section: ReportSectionReadModel, target: UndoTarget): string {
  const payload = sectionToDraftPayload(section);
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
