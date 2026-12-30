import { renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { useOverviewSubmissionDriver } from "../overview-input-provider/overview-item-submission";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { findOverviewDraftItem } from "./overview-editor-recovery";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

describe("receipt for an edit of a row still under its temporary id", () => {
  it("settles onto the server row and keeps the newer typing reachable", () => {
    const fields = {
      text: "Review",
      stageNames: ["Analysis"],
      pausedReason: "Pending data",
      nextStepText: "Ask for dates",
      priorityRank: 1,
    };
    const sent = {
      ...fields,
      status: "paused",
      parent: { kind: "product", id: "hub" },
      id: "temp",
    };
    // The save replaced the temporary id: the live row and its projection
    // carry the server id and the stable id from the receipt.
    const record = {
      ...fields,
      type: "current",
      projectId: "hub",
      id: "srv",
      stableId: "work",
      workflowStatus: "paused",
    };
    const projected = { ...sent, id: "srv", stableId: "work" };
    const receipt = {
      attemptToken: "save",
      scope: "instance",
      sequence: 5,
      version: 12,
      generation: "generation",
      reportSectionId: "section",
      itemIdentities: [{ clientId: "temp", serverId: "srv", stableId: "work" }],
      persistedItems: [record],
    };
    const section = {
      reportSectionId: "section",
      items: [record],
      projects: [],
      referencedProjects: [],
      activities: [],
    };
    const editor = {
      generation: "generation",
      draft: {
        receiptScope: "instance",
        autosave: { state: "idle", dirty: false, isInFlight: false },
        section,
        lastSaveReceipt: receipt,
      },
      view: { viewModel: { isReadOnly: false, ownCurrentWeekItems: [projected] } },
    } as unknown as ReadyEditor;
    // The lead typed past the submitted snapshot while the save was in flight.
    const input = { text: "newer" };
    const initial = {
      mode: "edit",
      generation: "generation",
      week: "current",
      target: { source: "current", recordId: "temp" },
      item: sent,
      draftStore: { getSnapshot: () => input },
      submission: {
        attempt: 1,
        receiptScope: "instance",
        saveArmed: true,
        activityObserved: true,
        token: "save",
        draftVersionBefore: 11,
        saveReceiptSequenceBefore: 4,
        inputSnapshot: { text: "submitted" },
        item: sent,
      },
    } as unknown as OverviewItemDialogState;
    const startedAttempt = { current: 1 as number | null };
    const createdFocus = { current: null };
    const { result } = renderHook(() => {
      const [dialog, setDialog] = useState<OverviewItemDialogState | null>(initial);
      useOverviewSubmissionDriver({
        editor,
        dialog,
        setDialog,
        recoveryReason: null,
        startedAttempt,
        createdFocus,
      });
      return dialog;
    });
    const settled = result.current;
    expect(settled?.submission).toBeNull();
    expect(settled?.draftStore.getSnapshot()).toEqual({ text: "newer" });
    expect(createdFocus.current).toBeNull();
    // After the submission clears, the dialog must still reach the same live
    // row under its server id, not the lost temporary id.
    const row = settled && findOverviewDraftItem(editor, settled);
    expect(row).toMatchObject({ id: "srv", stableId: "work" });
    if (!settled) throw new Error("the dialog must have settled onto the row");
    // A second save replaced the physical id again: the own row now carries
    // "srv2" under the same stable id, and a foreign row squats on "temp".
    const ownAgain = { ...record, id: "srv2" };
    const foreign = { ...record, id: "temp", stableId: "other" };
    section.items = [foreign, ownAgain];
    const moved = findOverviewDraftItem(editor, settled);
    expect(moved).toMatchObject({ id: "srv2", stableId: "work" });
    expect(settled.draftStore.getSnapshot()).toEqual({ text: "newer" });
    // With the own row deleted, the foreign row is not a fallback either.
    section.items = [foreign];
    expect(findOverviewDraftItem(editor, settled)).toBeUndefined();
  });
});
