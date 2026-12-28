import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../../test-utils/report-section-fixtures";
import {
  answerFinished,
  answerSignature,
  emptyFlowState,
  releaseConfirmed,
} from "../../guided-weekly-state/guided-flow-state";
import { CARRY_ITEM } from "../../tests/guided-carry.fixtures";
import { PROJECT_ID, REPORT_ID } from "../../tests/lead-status-overview.fixtures";
import type { CarryCandidate } from "../guided-weekly-model";
import { useCarryAnswers } from "./use-carry-answers";

type Args = Parameters<typeof useCarryAnswers>[0];

function candidate(stableId: string, text: string): CarryCandidate {
  return {
    stableId,
    text,
    source: "last-week",
    unitKey: PROJECT_ID,
    unitKind: "product",
    unitId: PROJECT_ID,
    unitName: "Payments",
    periodLabel: "Last week",
    weekStart: 0,
    stageNames: CARRY_ITEM.stageNames,
    workflowStatus: "in_progress",
    pausedReason: null,
    subject: { key: stableId, recordId: CARRY_ITEM.id ?? null, stableId, text },
    batchEligible: true,
    autoCarried: false,
  };
}

const first = candidate(String(CARRY_ITEM.stableId), CARRY_ITEM.text);
const second = candidate("a0000000-0000-4000-8000-000000000086", "Check the export");

function editorWith(items: (typeof CARRY_ITEM)[], sequence: number) {
  return {
    draft: {
      section: makeReportSectionFixture({ reportId: REPORT_ID, items }),
      autosave: { isInFlight: false },
      dirty: false,
      saveRecovery: null,
      lastSaveReceipt: { sequence },
    },
    outcomes: { pending: false },
  } as unknown as NonNullable<Args["editor"]>;
}

it("does not call an untouched automatic carry a different answer after another save", () => {
  const automatic = { ...CARRY_ITEM, carriedOver: true };
  const before = answerSignature(editorWith([automatic], 1), first.stableId);
  const state = emptyFlowState(REPORT_ID);
  const failure = answerFinished({
    candidate: { ...first, autoCarried: true },
    verdict: "done",
    refusedAt: { sequence: 1, before, verdict: "done" },
  });
  const next = releaseConfirmed({ ...state, ...failure(state) }, editorWith([automatic], 2));
  expect(next.differentAnswer).toBeNull();
});

it("keeps an incomplete pause open when a receipt for a different work arrives", () => {
  const before = answerSignature(editorWith([], 1), first.stableId);
  const state = emptyFlowState(REPORT_ID);
  const failure = answerFinished({
    candidate: first,
    verdict: "paused",
    refusedAt: { sequence: 1, before, verdict: "paused" },
  });
  const partial = releaseConfirmed({ ...state, ...failure(state) }, editorWith([CARRY_ITEM], 2));
  expect(partial.heldAnswers.has(first.stableId)).toBe(true);
  expect(partial.differentAnswer).toBeNull();
  const paused = { ...CARRY_ITEM, workflowStatus: "paused" as const, pausedReason: "Waiting" };
  const saved = releaseConfirmed(partial, editorWith([paused], 3));
  expect(saved.heldAnswers.size).toBe(0);
  expect(saved.differentAnswer).toBeNull();
});

it("keeps a warning for the first marked row after the next row saves", async () => {
  let active: Args["active"] = {
    ...emptyFlowState(REPORT_ID),
    selectedIds: new Set([first.stableId, second.stableId]),
  };
  const update: Args["update"] = (_, patch) => {
    active = { ...active, ...patch(active) };
  };
  const editor = editorWith([CARRY_ITEM], 2);
  const onVerdict = vi.fn(() => Promise.resolve(null));
  const { result, rerender } = renderHook(
    (candidates: Args["candidates"]) =>
      useCarryAnswers({ reportId: REPORT_ID, candidates, active, update, editor, onVerdict }),
    { initialProps: [first, second] },
  );
  const batch = result.current.answerMarked;
  rerender([second]);
  await act(async () => {
    await batch("done");
  });
  expect(onVerdict).toHaveBeenCalledOnce();
  expect(onVerdict).toHaveBeenCalledWith(second.subject, "done", undefined);
  expect(active.differentAnswer).toBe(first.text);
});
