import { describe, expect, it } from "vitest";

import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { StatusOverviewModel } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  findOverviewDraftItem,
  latestEditableRow,
  overviewEditorRecoveryReason,
} from "./overview-editor-recovery";

type Ready = Extract<LeadFormEditorHandle, { status: "ready" }>;

// The dialog reopened on a next-step field whose record id a save replaced, so
// only the stable id links it across the replacement. The next week's copy of
// the same work is listed first, so landing on the wrong week shows up in every
// assertion. Without a stable id the record id is the dialog's only handle.
function nextStepEdit(stableId: string | null = "work") {
  const staleId = stableId ? "before-save" : "row-current";
  const authored = {
    text: "Ship the recovery fix",
    tag: "general",
    status: "in-progress",
    stageNames: ["Delivery"],
    priorityRank: 1,
    pausedReason: null,
    nextStepText: "Ask for the sign-off",
  };
  const parent = { kind: "product", id: "hub" };
  const dialogItem = {
    ...authored,
    id: staleId,
    parent,
    ...(stableId ? { stableId } : {}),
  };
  const nextRow = {
    id: "row-next",
    stableId: "work",
    type: "next",
    projectId: "hub",
    text: authored.text,
    nextStepText: authored.nextStepText,
  };
  const currentRow = {
    id: "row-current",
    stableId: "work",
    type: "current",
    projectId: "hub",
    text: authored.text,
    nextStepText: authored.nextStepText,
  };
  const projectedCurrent = { ...authored, id: "row-current", parent };
  const projectedNext = { ...authored, id: "row-next", parent };
  const items = [nextRow, currentRow];
  const viewModel = {
    isReadOnly: false,
    ownCurrentWeekItems: [projectedCurrent],
    ownNextWeekItems: [projectedNext],
  };
  const editor = {
    generation: "generation",
    draft: {
      receiptScope: "instance",
      section: { reportSectionId: "section", items },
      lastSaveReceipt: null,
      saveRecovery: null,
    },
    view: { viewModel },
  } as unknown as Ready;
  const dialog = {
    mode: "edit",
    stableId,
    week: "current",
    generation: "generation",
    item: dialogItem,
    target: { source: "current", recordId: staleId, focusNextStep: true },
    submission: null,
  };
  const state = dialog as unknown as OverviewItemDialogState;
  const model = { units: [{ kind: "product", id: "hub" }] } as unknown as StatusOverviewModel;
  return {
    find: () => findOverviewDraftItem(editor, state),
    open: () => latestEditableRow(editor, state),
    reason: () => overviewEditorRecoveryReason(editor, state, { model }),
    items,
    dialog,
    currentRow,
    nextRow,
    projectedCurrent,
    projectedNext,
    ownCurrent: viewModel.ownCurrentWeekItems,
    ownNext: viewModel.ownNextWeekItems,
  };
}

describe("next-step recovery after a save replaced the row id", () => {
  it("finds the current row by stable id under the id the save returned", () => {
    const { find, open, reason, currentRow, projectedCurrent } = nextStepEdit();
    expect(find()).toBe(currentRow);
    expect(open()).toEqual({ item: projectedCurrent, week: "current" });
    expect(reason()).toBeNull();
  });

  it("reports a newer next step in the current projection and returns that row", () => {
    const { open, reason, projectedCurrent } = nextStepEdit();
    projectedCurrent.nextStepText = "Sign-off arrived";
    expect(typeof reason()).toBe("string");
    expect(open()?.item.nextStepText).toBe("Sign-off arrived");
  });

  it("has nothing to open or reconcile once the current row is deleted", () => {
    const { find, open, reason, items, currentRow } = nextStepEdit();
    items.splice(items.indexOf(currentRow), 1);
    expect(find()).toBeUndefined();
    expect(open()).toBeUndefined();
    expect(typeof reason()).toBe("string");
  });

  it("matches the record id exactly when the dialog carries no stable id", () => {
    const { find, currentRow } = nextStepEdit(null);
    expect(find()).toBe(currentRow);
    currentRow.id = "row-remapped";
    expect(find()).toBeUndefined();
  });

  it("does not adopt a foreign row that kept the stale record id", () => {
    const { find, open, reason, currentRow } = nextStepEdit();
    currentRow.id = "before-save";
    currentRow.stableId = "different";
    expect(find()).toBeUndefined(); // the stale id alone must not match a foreign stable id
    expect(open()).toBeUndefined(); // so the editor is not re-targeted
    expect(typeof reason()).toBe("string");
  });

  // An ordinary edit (focusNextStep=false) opens the row itself, so the row can
  // move weeks under the open dialog. The move keeps the stable id and replaces
  // the physical one, so exactly one row in the section carries the stable id.
  it("an ordinary edit reports the moved row as not in the selected week", () => {
    const t = createTranslatorFor("en", "leadErrors");
    const { find, open, reason, dialog, items, currentRow, nextRow, projectedNext, ownCurrent } =
      nextStepEdit();
    dialog.target.focusNextStep = false;
    // the work moved from the current to the next week: the move replaced the
    // physical id and emptied the current week, only the stable id links the row
    items.splice(items.indexOf(currentRow), 1);
    ownCurrent.length = 0;
    nextRow.id = "row-after-move";
    projectedNext.id = "row-after-move";
    expect(items.filter((row) => row.stableId === "work")).toEqual([nextRow]);
    expect(find()).toBe(nextRow); // the stable id resolves, only in the other week
    expect(open()).toEqual({ item: projectedNext, week: "next" }); // the moved row's projection
    expect(reason()).toBe(t("overview.recoveryNotInSelectedWeek")); // the open week says so
  });

  it("an ordinary edit has nothing to open once the moved row is deleted", () => {
    const { find, open, reason, dialog, items, currentRow, nextRow, ownCurrent, ownNext } =
      nextStepEdit();
    dialog.target.focusNextStep = false;
    // the row reached the next week and was deleted there: nothing is left to open
    items.splice(items.indexOf(currentRow), 1);
    items.splice(items.indexOf(nextRow), 1);
    ownCurrent.length = 0;
    ownNext.length = 0;
    expect(find()).toBeUndefined();
    expect(open()).toBeUndefined();
    expect(typeof reason()).toBe("string");
  });

  it("an ordinary edit still opens its own current row beside a foreign next row", () => {
    const { find, open, reason, dialog, items, nextRow, currentRow, projectedCurrent } =
      nextStepEdit();
    dialog.target.focusNextStep = false;
    // the next week lists another work: another physical id, another stable id
    nextRow.stableId = "other";
    expect(items.filter((row) => row.stableId === "work")).toEqual([currentRow]);
    expect(find()).toBe(currentRow);
    expect(open()).toEqual({ item: projectedCurrent, week: "current" });
    expect(reason()).toBeNull();
  });

  // The fixture lists the same stable id in both weeks: a real move leaves one
  // row, so this duplicate is artificial and exists only to prove that for an
  // ordinary edit the week, not the list order, decides which row is matched.
  it.each([
    { order: "the next week is listed first", currentFirst: false },
    { order: "the current week is listed first", currentFirst: true },
  ])("an ordinary edit picks the current week when $order", ({ currentFirst }) => {
    const { find, open, reason, dialog, items, currentRow, projectedCurrent } = nextStepEdit();
    dialog.target.focusNextStep = false;
    if (currentFirst) items.reverse();
    expect(find()).toBe(currentRow);
    expect(open()).toEqual({ item: projectedCurrent, week: "current" });
    expect(reason()).toBeNull();
  });
});
