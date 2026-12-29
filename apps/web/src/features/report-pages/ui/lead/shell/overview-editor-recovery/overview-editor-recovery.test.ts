import { describe, expect, it } from "vitest";

import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  findOverviewDraftItem,
  overviewAcknowledgedItem,
  overviewEditorRecoveryReason,
  overviewSubmittedItemIsCurrent,
} from "./overview-editor-recovery";

type Ready = Extract<LeadFormEditorHandle, { status: "ready" }>;
type RecoveryOptions = Parameters<typeof overviewEditorRecoveryReason>[2];
const kinds = ["temporary", "created"] as const;
type PausedEditKind = "status" | "temporary" | "created";

interface PausedEditIds {
  saved: boolean;
  savedId: string;
  clientId: string;
  submittedId: string;
  recordId: string;
  dialogStableId: string | null;
  mode: "create" | "edit";
}

function pausedEditIds(kind: PausedEditKind): PausedEditIds {
  if (kind === "status") {
    return {
      saved: false,
      savedId: "after",
      clientId: "after-status",
      submittedId: "before-status",
      recordId: "after",
      dialogStableId: "work",
      mode: "edit",
    };
  }
  return {
    saved: true,
    savedId: "srv",
    clientId: "temp",
    submittedId: "temp",
    recordId: "temp",
    dialogStableId: null,
    mode: kind === "created" ? "create" : "edit",
  };
}

function pausedEdit(kind: PausedEditKind = "status") {
  const ids = pausedEditIds(kind);
  const content = {
    text: "Review",
    stageNames: ["Analysis"],
    pausedReason: "Pending data",
    nextStepText: "Ask for dates",
    priorityRank: 1,
  };
  const receiptRecord = {
    ...content,
    stableId: "work",
    type: "current",
    projectId: "hub",
    id: ids.savedId,
    workflowStatus: "paused",
  };
  const record = { ...receiptRecord }; // the live draft row
  const projection = { ...content, status: "paused", parent: { kind: "product", id: "hub" } };
  const projected = { ...projection, stableId: "work", id: ids.savedId }; // the live projection
  const submitted = ids.saved
    ? { ...projection, id: ids.submittedId } // before the acknowledgement: temp id, no stableId
    : { ...projection, stableId: "work", id: ids.submittedId };
  const identity = { stableId: "work", clientId: ids.clientId, serverId: ids.savedId };
  const receipt = {
    attemptToken: "save",
    scope: "instance",
    sequence: 5,
    version: 12,
    generation: "generation",
    reportSectionId: "section",
    itemIdentities: [identity],
    persistedItems: [receiptRecord],
  };
  const section = {
    reportSectionId: "section",
    items: [record],
    projects: [],
    referencedProjects: [],
    activities: [],
  };
  const draft = {
    receiptScope: "instance",
    section,
    lastSaveReceipt: receipt as typeof receipt | null,
  };
  const viewModel = { ownCurrentWeekItems: [projected] };
  const editor = { generation: "generation", draft, view: { viewModel } } as unknown as Ready;
  const dialog = {
    mode: ids.mode,
    stableId: ids.dialogStableId,
    week: "current",
    generation: "generation",
    target: {
      recordId: ids.recordId,
      source: "current",
      unitId: "hub",
      unitKind: "product",
      focusNextStep: kind === "temporary",
    },
    submission: {
      item: submitted,
      saveArmed: true,
      token: "save",
      draftVersionBefore: 11,
      saveReceiptSequenceBefore: 4,
      receiptScope: "instance",
    },
  };
  const state = () => dialog as unknown as OverviewItemDialogState;
  return {
    record,
    receiptRecord,
    identity,
    receipt,
    projected,
    section,
    viewModel,
    draft,
    dialog,
    read: () => overviewAcknowledgedItem(editor, state()),
    findDraft: () => findOverviewDraftItem(editor, state()),
    isCurrent: () => overviewSubmittedItemIsCurrent(editor, state()),
    recoveryReason: (units: unknown[]) =>
      overviewEditorRecoveryReason(editor, state(), {
        model: { units },
      } as unknown as RecoveryOptions),
  };
}

describe("confirmation after a quick status save replaces the row id", () => {
  it("acknowledges the same paused work with priority and a next step", () => {
    expect(pausedEdit().read()).toEqual({ stableId: "work", week: "current" });
  });

  it("rejects another work even if its client id matches", () => {
    const { read, record, receiptRecord, identity } = pausedEdit();
    identity.clientId = "before-status";
    identity.stableId = "other";
    record.stableId = "other";
    receiptRecord.stableId = "other";
    expect(read()).toBeUndefined();
  });

  it("never uses a matching stable id to acknowledge a different create", () => {
    const { read, dialog } = pausedEdit();
    dialog.mode = "create";
    expect(read()).toBeUndefined();
  });

  it("rejects an unrelated attempt, changed receipt or later typing", () => {
    const { read, receipt, receiptRecord, projected } = pausedEdit();
    receipt.attemptToken = "other";
    expect(read()).toBeUndefined();
    receipt.attemptToken = "save";
    receiptRecord.priorityRank = 2;
    expect(read()).toBeUndefined();
    receiptRecord.priorityRank = 1;
    projected.nextStepText = "Newer";
    expect(read()).toBeUndefined();
  });
});

describe("a quick save acknowledged the temp row while the dialog is open", () => {
  it.each([false, true])(
    "requires the matching receipt for an edit (focusNextStep=%s)",
    (focusNextStep) => {
      const base = pausedEdit("temporary");
      base.dialog.target.focusNextStep = focusNextStep;
      // the acknowledgement really replaced the temp id on the live row and projection
      expect(base.record).toMatchObject({ id: "srv", stableId: "work" });
      expect(base.projected).toMatchObject({ id: "srv", stableId: "work" });
      expect(base.dialog.submission.item).toMatchObject({ id: "temp" });
      expect(base.dialog.submission.item).not.toHaveProperty("stableId");
      expect(base.findDraft()).toBe(base.record);
      base.receipt.attemptToken = "other";
      expect(base.findDraft()).toBeUndefined();
      base.receipt.attemptToken = "save";
      base.identity.serverId = "elsewhere";
      expect(base.findDraft()).toBeUndefined();
      base.identity.serverId = "srv";
      base.identity.stableId = "other";
      expect(base.findDraft()).toBeUndefined();
      base.identity.stableId = "work";
      base.identity.clientId = "elsewhere";
      expect(base.findDraft()).toBeUndefined();
      base.identity.clientId = "temp";
      expect(base.findDraft()).toBe(base.record);
      base.draft.lastSaveReceipt = null;
      expect(base.findDraft()).toBeUndefined();
    },
  );

  it.each(kinds)("tracks the swapped row through typing and removal for %s", (kind) => {
    const base = pausedEdit(kind);
    expect(base.isCurrent()).toBe(true);
    expect(base.read()).toEqual({ stableId: "work", week: "current" });
    // the next step changed after the acknowledged save
    base.record.nextStepText = "Later";
    base.projected.nextStepText = "Later";
    expect(base.isCurrent()).toBe(false);
    expect(base.read()).toBeUndefined();
    base.record.nextStepText = "Ask for dates";
    base.projected.nextStepText = "Ask for dates";
    // the row left both the draft and the projection
    base.section.items.length = 0;
    base.viewModel.ownCurrentWeekItems.length = 0;
    expect(base.isCurrent()).toBe(false);
    expect(base.read()).toBeUndefined();
  });
});

describe("recovery reason rejects a create against the hub unit", () => {
  it("rejects a missing, historical or wrong-kind unit", () => {
    const base = pausedEdit("created");
    const gone = createTranslatorFor("en", "leadErrors")("overview.recoveryUnitUnavailable");
    expect(base.recoveryReason([])).toBe(gone);
    expect(base.recoveryReason([{ kind: "product", id: "hub", historical: true }])).toBe(gone);
    expect(base.recoveryReason([{ kind: "activity", id: "hub" }])).toBe(gone);
  });

  it("keeps an available unit and reports the unconfirmed save only after the item moved", () => {
    const unconfirmed = createTranslatorFor(
      "en",
      "leadErrors",
    )("overview.recoverySubmittedNotConfirmed");
    const units = [{ kind: "product", id: "hub" }];
    // the temporary row swaps its id while focusNextStep is set on the target
    for (const kind of kinds) {
      const base = pausedEdit(kind);
      expect(base.recoveryReason(units)).toBeNull();
      base.record.nextStepText = "Later";
      base.projected.nextStepText = "Later";
      expect(base.recoveryReason(units)).toBe(unconfirmed);
    }
  });
});

describe("the acknowledgement must match the week the dialog confirms", () => {
  // a moved row keeps both ids and its stable id: only the week can reject it
  it.each(["receipt row", "live row"] as const)("rejects a %s of another week", (where) => {
    for (const kind of kinds) {
      const base = pausedEdit(kind);
      expect(base.read()).toEqual({ stableId: "work", week: "current" });
      const row = where === "receipt row" ? base.receiptRecord : base.record;
      row.type = "next";
      expect(base.read()).toBeUndefined();
      // the current-week projection is untouched, so the week alone rejected it
      expect(base.viewModel.ownCurrentWeekItems).toContain(base.projected);
      row.type = "current";
      expect(base.read()).toEqual({ stableId: "work", week: "current" });
    }
  });

  // synthetic decoy with the same stable id, like nothing in the database: other
  // client and server id, week "next", other text; only the array order varies
  it.each(["own first", "decoy first"] as const)(
    "acknowledges only the current-week row (receipt items: %s)",
    (order) => {
      const base = pausedEdit("status");
      const identity = { stableId: "work", clientId: "next-client", serverId: "next-server" };
      const record = { ...base.receiptRecord, text: "Moved on", type: "next", id: "next-server" };
      const own = order === "own first";
      base.receipt.itemIdentities = own ? [base.identity, identity] : [identity, base.identity];
      base.receipt.persistedItems = own
        ? [base.receiptRecord, record]
        : [record, base.receiptRecord];
      expect(base.read()).toEqual({ stableId: "work", week: "current" });
      // removing our own identity leaves the decoy, which must not acknowledge
      base.receipt.itemIdentities = [identity];
      expect(base.read()).toBeUndefined();
    },
  );
});
