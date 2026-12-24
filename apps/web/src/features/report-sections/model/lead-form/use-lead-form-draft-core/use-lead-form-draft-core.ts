"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useCallback, useState } from "react";

import type {
  AutosaveController,
  AutosaveRecovery,
  AutosaveSaveReceipt,
  PersistedSaveResult,
} from "../../autosave/autosave-types";
import {
  type UnsavedEditsHandle,
  useDraftConflict,
} from "../../autosave/unsaved-edits/use-unsaved-edits";
import type { DraftStageMemory } from "../../draft-stage-memory";
import type { DraftSaveContent } from "../../lead-form-2/lead-section-draft-payload";
import type { DraftPatch } from "../draft/lead-form-draft-patch";
import { type LeadFormGeneration, leadFormGenerationOf } from "../lead-form-generation";
import type { SubmitOutcome } from "../lead-form-submit-context";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import type { LeadFormOutcomeActions } from "../outcome-coordinator/use-lead-form-outcome-coordinator";
import {
  useConflictReload,
  useDraftPayload,
  useDraftSubmit,
  useDraftVersion,
  useGenerationCapture,
} from "./use-lead-form-draft-parts";
import { useDraftOutcomes, useDraftSync } from "./use-lead-form-draft-wiring";

interface LeadFormDraftCoreArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly sectionIdForActions: string | null;
  readonly serverReadOnly: boolean;
  readonly refetchSection: () => Promise<unknown>;
}

interface LeadFormDraftAutosave extends AutosaveController {
  readonly retrySameAttempt: (token: string) => boolean;
  readonly isRecoveryBlocked: () => boolean;
}

export interface LeadFormDraftCore {
  readonly generation: LeadFormGeneration | null;
  readonly draft: ReportSectionReadModel | null;
  readonly draftPayload: DraftSaveContent | null;
  readonly dirty: boolean;
  readonly autosave: LeadFormDraftAutosave;
  readonly lastSaveReceipt: AutosaveSaveReceipt | null;
  readonly receiptScope: string;
  readonly stageMemory: DraftStageMemory;
  readonly adoptServerSection: (section: ReportSectionReadModel) => void;
  readonly outcomes: LeadFormOutcomeActions;
  readonly version: number;
  readonly isSubmitted: boolean;
  readonly markUnsubmitted: () => void;
  readonly setVersionSafe: (next: number) => void;
  readonly save: () => Promise<void>;
  readonly savePersisted: (token: string) => Promise<PersistedSaveResult>;
  readonly abandonPersisted: (token: string) => void;
  readonly saveRecovery: AutosaveRecovery | null;
  readonly retrySameAttempt: (token: string) => boolean;
  readonly submit: () => Promise<SubmitOutcome>;
  readonly reloadAfterConflict: () => void;
  readonly apply: (patch: DraftPatch) => void;
  /** The author's edits a newer version replaced; null when there are none. */
  readonly unsavedEdits: UnsavedEditsHandle | null;
}

// The editable section state, its optimistic-lock version, and what a version
// conflict does with them.
function useDraftState({ generation, sectionIdForActions, refetchSection }: LeadFormDraftCoreArgs) {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [draftSection, setDraftSection] = useState<ReportSectionReadModel | null>(null);
  const { version, versionRef, setVersionSafe, acceptVersion } =
    useDraftVersion(sectionIdForActions);
  const captureGeneration = useGenerationCapture(generation);
  const conflict = useDraftConflict(draftSection, version);
  const handleConflict = useConflictReload(refetchSection, captureGeneration, conflict.begin);
  const draftPayload = useDraftPayload(draftSection);
  return {
    isSubmitted,
    setIsSubmitted,
    draftSection,
    setDraftSection,
    version,
    versionRef,
    setVersionSafe,
    acceptVersion,
    captureGeneration,
    conflict,
    handleConflict,
    draftPayload,
  };
}

// The autosave/reseed conversation with the server.
function useCoreSync(args: LeadFormDraftCoreArgs, state: ReturnType<typeof useDraftState>) {
  return useDraftSync({
    writePort: args.writePort,
    generation: args.generation,
    serverSection: args.serverSection,
    sectionId: args.sectionIdForActions,
    draftSection: state.draftSection,
    draftPayload: state.draftPayload,
    readOnly: state.isSubmitted || args.serverReadOnly,
    version: state.version,
    setVersionSafe: state.setVersionSafe,
    acceptVersion: state.acceptVersion,
    setIsSubmitted: state.setIsSubmitted,
    setDraftSection: state.setDraftSection,
    handleConflict: state.handleConflict,
    conflict: state.conflict,
  });
}

// What that conversation lets the Lead do.
function useCoreOutcomes(
  args: LeadFormDraftCoreArgs,
  state: ReturnType<typeof useDraftState>,
  serverSync: ReturnType<typeof useCoreSync>,
) {
  return useDraftOutcomes({
    writePort: args.writePort,
    generation: args.generation,
    sectionId: args.sectionIdForActions,
    draftSection: state.draftSection,
    version: state.version,
    serverSync,
    serverReadOnly: args.serverReadOnly,
    isSubmitted: state.isSubmitted,
    acceptVersion: state.acceptVersion,
    setDraftSection: state.setDraftSection,
    conflict: state.conflict,
    handleConflict: state.handleConflict,
  });
}

function useCoreSubmit(
  args: LeadFormDraftCoreArgs,
  state: ReturnType<typeof useDraftState>,
  isOutcomeLocked: () => boolean,
) {
  const { draftSection } = state;
  return useDraftSubmit({
    writePort: args.writePort,
    generation: args.generation,
    sectionIdForActions: args.sectionIdForActions,
    draftPayload: state.draftPayload,
    draftGeneration: draftSection && leadFormGenerationOf(draftSection),
    versionRef: state.versionRef,
    isOutcomeLocked,
    captureGeneration: state.captureGeneration,
    acceptVersion: state.acceptVersion,
    handleConflict: state.handleConflict,
    setIsSubmitted: state.setIsSubmitted,
  });
}

function autosaveMembers({ autosave }: ReturnType<typeof useCoreSync>) {
  return {
    dirty: autosave.dirty,
    save: autosave.forceSave,
    abandonPersisted: autosave.abandonPersisted,
    saveRecovery: autosave.recovery ?? null,
    retrySameAttempt: autosave.retrySameAttempt,
  };
}

// The local draft engine: editable section state, its optimistic-lock version,
// and the autosave/reseed conversation with the server.
export function useLeadFormDraftCore(args: LeadFormDraftCoreArgs): LeadFormDraftCore {
  const state = useDraftState(args);
  const { setIsSubmitted } = state;
  const serverSync = useCoreSync(args, state);
  const { outcomeCoordinator, writes, outcomes } = useCoreOutcomes(args, state, serverSync);
  const markUnsubmitted = useCallback(() => {
    setIsSubmitted(false);
  }, [setIsSubmitted]);
  const submit = useCoreSubmit(args, state, outcomeCoordinator.isLocked);
  return {
    generation: args.generation,
    draft: state.draftSection,
    draftPayload: state.draftPayload,
    ...serverSync,
    ...autosaveMembers(serverSync),
    outcomes,
    version: state.version,
    isSubmitted: state.isSubmitted,
    markUnsubmitted,
    setVersionSafe: state.setVersionSafe,
    submit,
    reloadAfterConflict: state.handleConflict,
    ...writes,
  };
}
