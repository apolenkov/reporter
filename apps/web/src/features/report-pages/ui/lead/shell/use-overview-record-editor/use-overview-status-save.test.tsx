import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import type { StatusOverviewItem } from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { useOverviewStagesSave, useOverviewStatusSave } from "./use-overview-status-save";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
const stableId = "80000000-0000-4000-8000-000000000003";
const recordId = "80000000-0000-4000-8000-000000000005";
const raw = {
  id: recordId,
  stableId,
  type: "current" as const,
  text: "Current result",
  nextStepText: "Explicit next plan",
  workflowStatus: "in_progress" as const,
  carriedOver: false,
  tag: "delivery",
  stageNames: ["Development"],
};
const item = {
  recordId,
  stableId,
  source: "current",
  editTarget: { source: "current", recordId },
} as StatusOverviewItem;
function setup() {
  const section = makeReportSectionFixture({ items: [raw] });
  const editor = {
    generation: "generation-1",
    view: { viewModel: { isReadOnly: false } },
    draft: { section, apply: vi.fn() },
    outcomes: { pending: false },
  } as unknown as ReadyEditor;
  const hook = renderHook((ready: ReadyEditor) => useOverviewStatusSave(ready), {
    initialProps: editor,
  });
  return { editor, hook };
}

describe("inline status save guards", () => {
  it("finds the same stable item after a physical-id remint", async () => {
    const { editor, hook } = setup();
    hook.rerender({
      ...editor,
      draft: {
        ...editor.draft,
        section: {
          ...editor.draft.section,
          items: [{ ...raw, id: "reminted" }],
        },
      },
    });
    await act(() => hook.result.current(item, "done", { nextStepAction: "clear" }));
    expect(editor.draft.apply).toHaveBeenCalledWith({
      kind: "item-patch",
      itemId: "reminted",
      patch: {
        workflowStatus: "done",
        nextStepText: null,
        pausedReason: null,
        carriedOver: false,
      },
    });
  });
  it("refuses a status write when the report becomes read-only", async () => {
    const { editor, hook } = setup();
    hook.rerender({
      ...editor,
      view: {
        ...editor.view,
        viewModel: { ...editor.view.viewModel, isReadOnly: true },
      },
    });
    await expect(hook.result.current(item, "paused", { pausedReason: "Waiting" })).resolves.toMatch(
      /read-only/,
    );
    expect(editor.draft.apply).not.toHaveBeenCalled();
  });
  it("does not execute queued input in a different generation", async () => {
    const { editor, hook } = setup();
    hook.rerender({
      ...editor,
      outcomes: { ...editor.outcomes, pending: true },
    });
    const pending = hook.result.current(item, "paused", {
      pausedReason: "Waiting",
    });
    hook.rerender({ ...editor, generation: "different" });
    await expect(pending).resolves.toMatch(/context changed/);
    expect(editor.draft.apply).not.toHaveBeenCalled();
  });
  it("fails closed without a generation instead of inventing a fallback", async () => {
    const { editor, hook } = setup();
    hook.rerender({ ...editor, generation: null });
    await expect(hook.result.current(item, "paused", { pausedReason: "Waiting" })).resolves.toMatch(
      /no longer available/,
    );
    expect(editor.draft.apply).not.toHaveBeenCalled();
  });
});

it("patches only stages on the latest draft item", async () => {
  const { editor } = setup();
  const section = {
    ...editor.draft.section,
    items: [{ ...raw, id: "reminted", projectId: "product" }],
    projects: [
      {
        projectId: "product",
        ownedStages: [{ stageName: "Development" }, { stageName: "Testing" }],
      },
    ],
  } as unknown as ReadyEditor["draft"]["section"];
  const current = { ...editor, draft: { ...editor.draft, section } };
  const hook = renderHook(() => useOverviewStagesSave(current));
  await expect(hook.result.current(item, ["Development", "Testing"])).resolves.toBeNull();
  expect(editor.draft.apply).toHaveBeenCalledWith({
    kind: "item-patch",
    itemId: "reminted",
    patch: { stageNames: ["Development", "Testing"] },
  });
});

it.each([
  ["Current first", ["current", "next"]],
  ["Next first", ["next", "current"]],
  // Table-driven case: the callback arguments follow the case-tuple positions.
] as const)("targets the Next occurrence of a shared stable item (%s)", async (_label, order) => {
  const { editor } = setup();
  const rows = order.map((type) => ({
    ...raw,
    id: `row-${type}`,
    type,
    projectId: "product",
  }));
  const section = {
    ...editor.draft.section,
    items: rows,
    projects: [
      {
        projectId: "product",
        ownedStages: [{ stageName: "Development" }, { stageName: "Testing" }],
      },
    ],
  } as unknown as ReadyEditor["draft"]["section"];
  const current = { ...editor, draft: { ...editor.draft, section } };
  const hook = renderHook(() => useOverviewStagesSave(current));
  const nextItem = {
    ...item,
    source: "next",
    editTarget: { source: "next", recordId: "row-next" },
  } as StatusOverviewItem;
  await expect(hook.result.current(nextItem, ["Development", "Testing"])).resolves.toBeNull();
  expect(editor.draft.apply).toHaveBeenCalledWith({
    kind: "item-patch",
    itemId: "row-next",
    patch: { stageNames: ["Development", "Testing"] },
  });
});
