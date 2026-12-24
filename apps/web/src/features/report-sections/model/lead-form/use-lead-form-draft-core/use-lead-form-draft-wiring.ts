"use client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useMemo } from "react";

import type { PersistedSaveResult } from "../../autosave/autosave-types";
import { useConflictAwareWrites } from "../../autosave/unsaved-edits/use-conflict-aware-writes";
import {
  type DraftConflict,
  useConflictBaseline,
} from "../../autosave/unsaved-edits/use-unsaved-edits";
import {
  useDraftServerSync,
  type UseDraftServerSyncResult,
} from "../../autosave/use-lead-form-autosave/use-lead-form-server-sync";
import { countLocalOnlyRows } from "../../lead-form-2/lead-section-draft-payload";
import type { LeadFormGeneration } from "../lead-form-generation";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { useStageMemoryApply } from "../lead-form-write-port/use-draft-stage-memory";
import type { LeadFormOutcomeActions } from "../outcome-coordinator/use-lead-form-outcome-coordinator";
import { useLeadFormOutcomeCoordinator } from "../outcome-coordinator/use-lead-form-outcome-coordinator";
import {
  type useDraftPayload,
  useGenerationBoundApply,
  useOutcomeActions,
} from "./use-lead-form-draft-parts";

interface DraftSyncArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly sectionId: string | null;
  readonly draftSection: ReportSectionReadModel | null;
  readonly draftPayload: ReturnType<typeof useDraftPayload>;
  readonly readOnly: boolean;
  readonly version: number;
  readonly setVersionSafe: (next: number) => void;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly setIsSubmitted: Dispatch<SetStateAction<boolean>>;
  readonly setDraftSection: Dispatch<SetStateAction<ReportSectionReadModel | null>>;
  readonly handleConflict: () => void;
  readonly conflict: DraftConflict;
}

function useReceiptScope(generation: LeadFormGeneration | null): string {
  return useMemo(() => `${generation ?? "inactive"}:${crypto.randomUUID()}`, [generation]);
}

export function useDraftSync(args: DraftSyncArgs): UseDraftServerSyncResult {
  const { sectionId, draftSection, draftPayload, readOnly, conflict, ...passed } = args;
  const { input } = conflict;
  // Partially typed rows never reach the payload, so the autosave key cannot see
  // them. The reseed and unload paths still treat them as local edits.
  const localOnlyRows = draftSection === null ? 0 : countLocalOnlyRows(draftSection);
  const receiptScope = useReceiptScope(passed.generation);
  const serverSync = useDraftServerSync({
    ...passed,
    receiptScope,
    reportSectionId: sectionId === "" ? null : sectionId,
    payload: draftPayload,
    enabled: !readOnly && draftSection !== null,
    localOnlyRows,
    onSectionWritten: input.confirmSaved,
  });
  // After the reseed, so a conflict still sees the section it replaces.
  useConflictBaseline({
    input,
    serverSection: passed.serverSection,
    version: passed.version,
    recoveryOpen: serverSync.autosave.recovery != null,
  });
  return serverSync;
}

interface DraftOutcomesArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly sectionId: string | null;
  readonly draftSection: ReportSectionReadModel | null;
  readonly version: number;
  readonly serverSync: ReturnType<typeof useDraftSync>;
  readonly serverReadOnly: boolean;
  readonly isSubmitted: boolean;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly setDraftSection: Dispatch<SetStateAction<ReportSectionReadModel | null>>;
  readonly conflict: DraftConflict;
  readonly handleConflict: () => void;
}

interface DraftOutcomes {
  outcomeCoordinator: LeadFormOutcomeActions & { readonly isLocked: () => boolean };
  writes: ReturnType<typeof useConflictAwareWrites<Promise<PersistedSaveResult>>>;
  outcomes: LeadFormOutcomeActions;
}

// Every record save enters the draft as a patch; remembering the changed
// stage selections at this single seam covers Item, Risk and Decision saves
// from any surface and keeps Cancel out of the memory.
function useRememberedApply(
  { generation, draftSection, serverSync, setDraftSection }: DraftOutcomesArgs,
  isLocked: () => boolean,
) {
  const applyDraft = useGenerationBoundApply(generation, setDraftSection, isLocked);
  return useStageMemoryApply({
    apply: applyDraft,
    draftSection,
    stageMemory: serverSync.stageMemory,
  });
}

export function useDraftOutcomes(args: DraftOutcomesArgs): DraftOutcomes {
  const { writePort, generation, sectionId, draftSection, version, serverSync } = args;
  const { serverReadOnly, isSubmitted, acceptVersion, conflict, handleConflict } = args;
  const outcomeCoordinator = useLeadFormOutcomeCoordinator({
    writePort,
    generation,
    sectionId,
    draftSection,
    version,
    autosave: serverSync.autosave,
    readOnly: serverReadOnly,
    submitted: isSubmitted,
    acceptVersion,
    adoptServerSection: serverSync.adoptServerSection,
  });
  const apply = useRememberedApply(args, outcomeCoordinator.isLocked);
  const outcomes = useOutcomeActions(outcomeCoordinator);
  const writes = useConflictAwareWrites({
    conflict,
    draft: draftSection,
    readOnly: isSubmitted || serverReadOnly,
    apply,
    savePersisted: serverSync.autosave.savePersisted,
    loadAgain: handleConflict,
  });
  return { outcomeCoordinator, writes, outcomes };
}
