import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { createDraftStageMemory } from "../../draft-stage-memory";
import type { KanbanItem } from "../../status-overview-next-step/types";
import { useStageMemoryApply } from "../lead-form-write-port/use-draft-stage-memory";
import { makeDraftMergeSection, PROJECT_ID } from "./lead-form-draft-merge-test-fixtures";
import { applyDraftPatch } from "./lead-form-draft-patch";

it("puts five consecutive entries after the largest section ID despite clock skew", () => {
  const floor = "f1234567-0000-7ffe-a000-000000000001";
  const section = makeDraftMergeSection();
  const entries: KanbanItem[] = Array.from({ length: 5 }, (_, index) => ({
    id: crypto.randomUUID(),
    parent: { kind: "product", id: PROJECT_ID },
    productId: PROJECT_ID,
    productName: "Test Product",
    activityId: null,
    stageNames: ["Development"],
    status: "in-progress",
    text: String(index + 1),
    author: "Lead",
  }));
  const original = {
    ...section,
    items: [],
    risks: section.risks.map((row) => ({ ...row, stableId: floor })),
  };
  expect(original.risks.length).toBeGreaterThan(0);
  let saved: typeof section = original;
  const { result, rerender } = renderHook(() =>
    useStageMemoryApply({
      draftSection: saved,
      stageMemory: createDraftStageMemory(),
      apply: (patch) => {
        saved = applyDraftPatch(saved, patch);
      },
    }),
  );
  const items: KanbanItem[] = [];
  for (const entry of entries) {
    items.push(entry);
    result.current({ kind: "week-items", week: "current", items: [...items] });
    rerender();
  }
  const ids = saved.items.map((row) => row.stableId);
  expect(ids.every((id) => id?.[14] === "7" && id > floor)).toBe(true);
  expect(new Set(ids).size).toBe(5);
  expect(ids).toEqual(ids.toSorted());
});

it("identifies new risks and decisions once for an entire draft patch", () => {
  const section = makeDraftMergeSection();
  const entry = {
    productId: PROJECT_ID,
    productName: "Test Product",
    stageNames: ["Development"],
    text: "New detail",
    impact: "Delay",
  };
  let saved = section;
  const { result } = renderHook(() =>
    useStageMemoryApply({
      draftSection: section,
      stageMemory: createDraftStageMemory(),
      apply: (patch) => {
        saved = applyDraftPatch(section, patch);
        expect(applyDraftPatch(section, patch)).toEqual(saved);
      },
    }),
  );
  const riskId = crypto.randomUUID();
  const decisionId = crypto.randomUUID();
  result.current({
    kind: "patch-sequence",
    patches: [
      {
        kind: "risks",
        risks: [{ ...entry, id: riskId, severity: "at-risk", mitigation: "Review" }],
      },
      {
        kind: "decisions",
        decisions: [{ ...entry, id: decisionId, deadline: null, owner: "Lead" }],
      },
    ],
  });
  const risk = saved.risks.find((row) => row.id === riskId)?.stableId;
  const decision = saved.decisions.find((row) => row.id === decisionId)?.stableId;
  expect(risk?.[14]).toBe("7");
  expect(decision?.[14]).toBe("7");
  expect(risk && decision && risk < decision).toBe(true);
});
