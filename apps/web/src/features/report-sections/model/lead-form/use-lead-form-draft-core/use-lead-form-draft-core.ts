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
import {
  useConflictReload,
  useDraftPayload,
  useDraftSubmit,
  useDraftVersion,
  useGenerationCapture,
} from "./use-lead-form-draft-parts";
import { useDraftOutcomes, useDraftSync } from "./use-lead-form-draft-wiring";
import type { LeadFormOutcomeActions } from "./use-lead-form-outcome-coordinator";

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

// The local draft engine: editable section state, its optimistic-lock version,
// and the autosave/reseed conversation with the server.
export function useLeadFormDraftCore({
  writePort,
  generation,
  serverSection,
  sectionIdForActions,
  serverReadOnly,
  refetchSection,
}: LeadFormDraftCoreArgs): LeadFormDraftCore {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [draftSection, setDraftSection] = useState<ReportSectionReadModel | null>(null);
  const { version, versionRef, setVersionSafe, acceptVersion } =
    useDraftVersion(sectionIdForActions);
  const captureGeneration = useGenerationCapture(generation);
  const conflict = useDraftConflict(draftSection, version);
  const handleConflict = useConflictReload(refetchSection, captureGeneration, conflict.begin);
  const draftPayload = useDraftPayload(draftSection);
  const serverSync = useDraftSync({
    writePort,
    generation,
    serverSection,
    sectionId: sectionIdForActions,
    draftSection,
    draftPayload,
    readOnly: isSubmitted || serverReadOnly,
    version,
    setVersionSafe,
    acceptVersion,
    setIsSubmitted,
    setDraftSection,
    handleConflict,
    conflict,
  });
  const { outcomeCoordinator, writes, outcomes } = useDraftOutcomes({
    writePort,
    generation,
    sectionId: sectionIdForActions,
    draftSection,
    version,
    serverSync,
    serverReadOnly,
    isSubmitted,
    acceptVersion,
    setDraftSection,
    conflict,
    handleConflict,
  });
  const markUnsubmitted = useCallback(() => setIsSubmitted(false), []);
  const submit = useDraftSubmit({
    writePort,
    generation,
    sectionIdForActions,
    draftPayload,
    draftGeneration: draftSection && leadFormGenerationOf(draftSection),
    versionRef,
    isOutcomeLocked: outcomeCoordinator.isLocked,
    captureGeneration,
    acceptVersion,
    handleConflict,
    setIsSubmitted,
  });
  return {
    generation,
    draft: draftSection,
    draftPayload,
    dirty: serverSync.autosave.dirty,
    ...serverSync,
    outcomes,
    version,
    isSubmitted,
    markUnsubmitted,
    setVersionSafe,
    save: serverSync.autosave.forceSave,
    abandonPersisted: serverSync.autosave.abandonPersisted,
    saveRecovery: serverSync.autosave.recovery ?? null,
    retrySameAttempt: serverSync.autosave.retrySameAttempt,
    submit,
    reloadAfterConflict: handleConflict,
    ...writes,
  };
}
