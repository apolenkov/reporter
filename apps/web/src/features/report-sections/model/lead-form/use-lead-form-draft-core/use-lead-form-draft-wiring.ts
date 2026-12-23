"use client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useMemo } from "react";

import type {
  AutosaveController,
  AutosaveSaveReceipt,
  PersistedSaveResult,
} from "../../autosave/autosave-types";
import {
  type DraftConflict,
  useConflictAwareWrites,
  useConflictBaseline,
} from "../../autosave/unsaved-edits/use-unsaved-edits";
import { useDraftServerSync } from "../../autosave/use-lead-form-autosave/use-lead-form-server-sync";
import type { DraftStageMemory } from "../../draft-stage-memory";
import { countLocalOnlyRows } from "../../lead-form-2/lead-section-draft-payload";
import type { LeadFormGeneration } from "../lead-form-generation";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { useStageMemoryApply } from "../lead-form-write-port/use-draft-stage-memory";
import {
  type useDraftPayload,
  useGenerationBoundApply,
  useOutcomeActions,
} from "./use-lead-form-draft-parts";
import type { LeadFormOutcomeActions } from "./use-lead-form-outcome-coordinator";
import { useLeadFormOutcomeCoordinator } from "./use-lead-form-outcome-coordinator";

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

export function useDraftSync({
  writePort,
  generation,
  serverSection,
  sectionId,
  draftSection,
  draftPayload,
  readOnly,
  version,
  setVersionSafe,
  acceptVersion,
  setIsSubmitted,
  setDraftSection,
  handleConflict,
  conflict: { input },
}: DraftSyncArgs): {
  autosave: AutosaveController & {
    retrySameAttempt: (token: string) => boolean;
    isRecoveryBlocked: () => boolean;
  };
  lastSaveReceipt: AutosaveSaveReceipt | null;
  receiptScope: string;
  stageMemory: DraftStageMemory;
  adoptServerSection: (section: ReportSectionReadModel) => void;
} {
  // Partially typed rows never reach the payload, so the autosave key cannot see
  // them. The reseed and unload paths still treat them as local edits.
  const localOnlyRows = draftSection === null ? 0 : countLocalOnlyRows(draftSection);
  const receiptScope = useMemo(
    () => `${generation ?? "inactive"}:${crypto.randomUUID()}`,
    [generation],
  );
  const serverSync = useDraftServerSync({
    generation,
    receiptScope,
    writePort,
    serverSection,
    reportSectionId: sectionId || null,
    payload: draftPayload,
    enabled: !readOnly && draftSection !== null,
    localOnlyRows,
    version,
    setVersionSafe,
    acceptVersion,
    setIsSubmitted,
    setDraftSection,
    handleConflict,
    onSectionWritten: input.confirmSaved,
  });
  // After the reseed, so a conflict still sees the section it replaces.
  useConflictBaseline({
    input,
    serverSection,
    version,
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

export function useDraftOutcomes({
  writePort,
  generation,
  sectionId,
  draftSection,
  version,
  serverSync,
  serverReadOnly,
  isSubmitted,
  acceptVersion,
  setDraftSection,
  conflict,
  handleConflict,
}: DraftOutcomesArgs): {
  outcomeCoordinator: LeadFormOutcomeActions & { readonly isLocked: () => boolean };
  writes: ReturnType<typeof useConflictAwareWrites<Promise<PersistedSaveResult>>>;
  outcomes: LeadFormOutcomeActions;
} {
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
  const applyDraft = useGenerationBoundApply(
    generation,
    setDraftSection,
    outcomeCoordinator.isLocked,
  );
  // Every record save enters the draft as a patch; remembering the changed
  // stage selections at this single seam covers Item, Risk and Decision saves
  // from any surface and keeps Cancel out of the memory.
  const apply = useStageMemoryApply({
    apply: applyDraft,
    draftSection,
    stageMemory: serverSync.stageMemory,
  });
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
