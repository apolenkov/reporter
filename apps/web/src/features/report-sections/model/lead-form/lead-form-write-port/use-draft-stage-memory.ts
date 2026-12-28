"use client";

import { recordIdSequence, type ReportSectionReadModel } from "@weeklyreport/shared";
import { useCallback, useContext, useState } from "react";

import {
  changedStageSelections,
  createDraftStageMemory,
  type DraftStageMemory,
} from "../../draft-stage-memory";
import type { DraftPatch } from "../draft/lead-form-draft-patch";
import { DraftStageMemoryScopeContext } from "../draft-stage-memory-scope";
import type { LeadFormGeneration } from "../lead-form-generation";

// The open draft's memory instance. A report-level scope owns it, so remounting
// the form for another view keeps it; without a scope (a record excerpt or a
// direct draft hook in tests) one instance per generation is kept locally.
export function useLeadFormStageMemory(generation: LeadFormGeneration | null): DraftStageMemory {
  const scope = useContext(DraftStageMemoryScopeContext);
  // The store is a mutable object, not rendered state: the stable instance is
  // the point. It is replaced only when the draft generation changes, and
  // adjusting state during render keeps that reset out of an effect.
  const [state, setState] = useState(() => ({
    generation,
    memory: createDraftStageMemory(),
  }));
  if (state.generation !== generation) {
    setState({ generation, memory: createDraftStageMemory() });
  }
  return scope === null ? state.memory : scope.read(generation);
}

// Allocate before React applies the patch: a replay must keep the original IDs.
function identifyNewRows<T extends { readonly id: string; readonly stableId?: string | undefined }>(
  rows: readonly T[],
  existing: readonly { readonly id?: string | undefined }[],
  next: (id: string) => string,
): T[] {
  const known = new Set(existing.map((row) => row.id));
  return rows.map((row) =>
    row.stableId || known.has(row.id) ? row : { ...row, stableId: next(row.id) },
  );
}

function identifyPatch(
  section: ReportSectionReadModel,
  patch: DraftPatch,
  next: (id: string) => string,
): DraftPatch {
  if (patch.kind === "week-items")
    return { ...patch, items: identifyNewRows(patch.items, section.items, next) };
  if (patch.kind === "decisions")
    return { ...patch, decisions: identifyNewRows(patch.decisions, section.decisions, next) };
  if (patch.kind === "risks")
    return { ...patch, risks: identifyNewRows(patch.risks, section.risks, next) };
  if (patch.kind === "patch-sequence")
    return {
      ...patch,
      patches: patch.patches.map((child) => identifyPatch(section, child, next)),
    };
  return patch;
}

// A compound patch can refer to one new row more than once.
function newRowIds(section: ReportSectionReadModel) {
  const assigned = new Map<string, string>();
  const at = recordIdSequence(section);
  return (id: string) => {
    const stableId = assigned.get(id) ?? at(assigned.size);
    assigned.set(id, stableId);
    return stableId;
  };
}

// Every record save enters the draft as a patch; remembering the changed stage
// selections at this single seam covers Item, Risk and Decision saves from any
// surface and keeps Cancel out of the memory.
export function useStageMemoryApply(args: {
  readonly apply: (patch: DraftPatch) => void;
  readonly draftSection: ReportSectionReadModel | null;
  readonly stageMemory: DraftStageMemory;
}): (patch: DraftPatch) => void {
  const { apply, draftSection, stageMemory } = args;
  return useCallback(
    (patch: DraftPatch) => {
      if (!draftSection) {
        apply(patch);
        return;
      }
      const identified = identifyPatch(draftSection, patch, newRowIds(draftSection));
      stageMemory.stageChangedSelections(changedStageSelections(draftSection, identified));
      apply(identified);
    },
    [apply, draftSection, stageMemory],
  );
}
