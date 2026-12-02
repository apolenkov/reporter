import { act } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  CREATED_ID,
  LINKED_ID,
  NEXT_TWIN_ID,
  overviewItem,
  priorSection,
  record,
  setup,
  STABLE_ID,
} from "./overview-verdict.test-support";
import type { UndoOffer } from "./use-overview-undo";

it("rechecks This week when a record arrives while the confirmation for Next week is open", async () => {
  const guardedWrite = vi.fn().mockResolvedValue(true);
  const { hook, commit, state } = setup({ nextTwin: true, guardedWrite });
  const prior = JSON.stringify(priorSection);
  let answer!: Promise<string | null>;
  act(() => {
    answer = hook.result.current.onVerdict(overviewItem, "done");
  });
  expect(hook.result.current.placement.week).toBe("next");
  commit({
    section: {
      ...state.section,
      items: [
        ...state.section.items,
        record({ id: LINKED_ID, type: "current" }),
      ],
    },
  });
  await act(async () => {
    hook.result.current.placement.choose(true);
    await Promise.resolve();
  });
  expect(hook.result.current.placement.week).toBe("current");
  await act(async () => {
    hook.result.current.placement.choose(true);
    await answer;
  });
  expect(guardedWrite).not.toHaveBeenCalled();
  expect(state.section.items).toHaveLength(2);
  expect(JSON.stringify(priorSection)).toBe(prior);
});

it.each([true, false])(
  "writes the existing Next occurrence only on acceptance (%s)",
  async (accept) => {
    const guardedWrite = vi.fn().mockResolvedValue(true);
    const { hook } = setup({ nextTwin: true, guardedWrite });
    let answer!: Promise<string | null>;
    act(() => {
      answer = hook.result.current.onVerdict(
        overviewItem,
        "paused",
        "Waiting for review",
      );
    });
    expect(hook.result.current.placement.week).toBe("next");
    await act(async () => {
      hook.result.current.placement.choose(accept);
      await answer;
    });
    if (accept)
      expect(guardedWrite.mock.calls[0]?.[0]).toMatchObject({
        patch: {
          kind: "item-patch",
          itemId: NEXT_TWIN_ID,
          patch: {
            type: "current",
            workflowStatus: "paused",
            pausedReason: "Waiting for review",
          },
        },
      });
    else expect(guardedWrite).not.toHaveBeenCalled();
  },
);

it("reports the saved continuation when the second, paused write fails", async () => {
  const guardedWrite = vi.fn().mockResolvedValue(false);
  const announce = vi.fn();
  const { hook, resolve, state } = setup({ guardedWrite, announce });
  const failure = await hook.result.current.onVerdict(
    overviewItem,
    "paused",
    "Waiting",
  );
  expect(resolve).toHaveBeenCalledOnce();
  expect(state.section.items).toHaveLength(1);
  expect(guardedWrite.mock.calls[0]?.[0]).toMatchObject({
    patch: {
      kind: "item-patch",
      itemId: state.section.items[0]?.id,
      patch: { workflowStatus: "paused", pausedReason: "Waiting" },
    },
  });
  expect(failure).toBe(
    "The plan was continued, but the pause was not applied. Try Paused again.",
  );
  expect(announce).not.toHaveBeenCalled();
});

it("binds Undo of Won’t do to the confirmed cancellation event", async () => {
  const eventId = crypto.randomUUID();
  const announce = vi.fn<(offer: UndoOffer) => void>();
  const { hook, getEditor } = setup({
    guardedWrite: vi.fn(),
    announce,
    resolve: (state, commit) => {
      const cancelled = record({
        id: CREATED_ID,
        resolution: {
          kind: "wont_do",
          eventId,
          reason: "Dropped",
          actorId: LINKED_ID,
          actorName: "Lead",
          occurredAt: new Date().toISOString(),
          previousState: {
            type: "next",
            workflowStatus: "planned",
            pausedReason: null,
            nextStepText: null,
            text: "Ship the importer",
          },
        },
      });
      const section = { ...state.section, items: [cancelled] };
      commit({ section });
      return Promise.resolve({ section, stableId: STABLE_ID, replayed: false });
    },
  });
  await expect(
    hook.result.current.onVerdict(overviewItem, "wont_do", "Dropped"),
  ).resolves.toBeNull();
  expect(announce.mock.calls[0]?.[0].reverse(getEditor())).toEqual({
    kind: "restore-outcome",
    recordId: CREATED_ID,
    stableId: STABLE_ID,
    undoEventId: eventId,
  });
});
