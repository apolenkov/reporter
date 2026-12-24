import { act, renderHook } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { MouseEvent } from "react";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../../../test-utils/expect-defined";
import {
  ACTIVITY_ITEM_ID,
  CURRENT_ITEM_ID,
} from "../../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import { LeadFormWriteError } from "../../../../../report-sections/model/lead-form/lead-form-write-port/lead-form-write-port";
import { workSignature } from "../overview-record-state/overview-undo";
import { buildRecordEditorHarness } from "../tests/overview-record-test-harness";
import { useOverviewUndo } from "../use-overview-record-editor/use-overview-undo";

afterEach(() => vi.useRealTimers());

it.each(["Move", "Undo"] as const)(
  "releases a superseded %s so later edits autosave",
  async (action) => {
    vi.useFakeTimers();
    const ordinary = Promise.withResolvers<ReportSectionReadModel>();
    const h = buildRecordEditorHarness((request): Promise<ReportSectionReadModel> =>
      h.calls.length === 1 ? ordinary.promise : Promise.resolve(h.reply(request)),
    );
    const success = vi.spyOn(toast, "success");
    const error = vi.spyOn(toast, "error");
    const { result } = renderHook(
      () => {
        const { editor } = h.useEditor();
        const undo = useOverviewUndo(
          { ...editor, outcomes: { ...editor.outcomes, pending: false } },
          false,
          null,
        );
        return { editor, undo };
      },
      { wrapper: h.wrapper },
    );
    const target = {
      kind: "item" as const,
      stableId: expectDefined(h.server.items[0]?.stableId),
    };
    const move = {
      kind: "item-patch" as const,
      itemId: CURRENT_ITEM_ID,
      patch: {
        type: "next" as const,
        workflowStatus: "planned" as const,
        pausedReason: null,
      },
    };
    const editOther = (text: string) => {
      result.current.editor.draft.apply({
        kind: "item-patch",
        itemId: ACTIVITY_ITEM_ID,
        patch: { text },
      });
    };
    act(() => {
      editOther("Earlier edit");
    });
    const { editor, undo } = result.current;
    const section = editor.draft.section;
    act(() => {
      // The ordinary write is in flight before the guarded patch reaches the engine.
      void editor.draft.save();
      if (action === "Move") {
        void undo.write({
          section,
          target,
          patch: move,
          reverse: () => null,
          message: "Moved",
        });
      } else {
        undo.announce({
          scope: editor.draft.receiptScope,
          signature: workSignature(section, target),
          target,
          reverse: () => move,
          message: "Moved to This week",
        });
        const button = success.mock.calls.at(-1)?.[1]?.action;
        if (!button || typeof button !== "object" || !("onClick" in button))
          throw new Error("Missing Undo action");
        button.onClick({
          preventDefault: vi.fn(),
        } as unknown as MouseEvent<HTMLButtonElement>);
      }
    });
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(h.calls).toHaveLength(1);
    expect(
      result.current.editor.draft.section.items.find((row) => row.id === CURRENT_ITEM_ID)?.type,
    ).toBe("next");
    await act(async () => {
      ordinary.reject(new LeadFormWriteError("error", "Earlier save failed"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(error).toHaveBeenCalledWith(
      action === "Undo" ? "Undo was not confirmed." : "The save was not confirmed.",
    );
    act(() => {
      editOther("Edit after superseded write");
    });
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(h.calls.at(-1)?.items).toContainEqual(
      expect.objectContaining({
        id: ACTIVITY_ITEM_ID,
        text: "Edit after superseded write",
      }),
    );
  },
);
