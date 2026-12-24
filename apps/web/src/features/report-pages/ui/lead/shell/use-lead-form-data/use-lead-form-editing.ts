"use client";

import type { MyHistoryEntry, ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useState } from "react";

import type { CrossAuthorRow } from "../../../../../report-sections";
import type {
  DraftPatch,
  DraftStageMemory,
  LeadFormGeneration,
  LeadSubmitReadiness,
  SubmitOutcome,
} from "../../../../../report-sections";
import type {
  AutosaveRecovery as DraftRecovery,
  AutosaveSaveReceipt,
  AutosaveSnapshot,
  DraftSaveContent,
  LeadFormOutcomeActions,
  PersistedSaveResult as DraftSaveResult,
  UnsavedEditsHandle,
} from "../../../../../report-sections/client";
import type { LeadFormWritePort } from "../../../../../report-sections/client";
import { useLeadFormDraft } from "../../../../../report-sections/client";
import type { LeadFormAddSignals } from "../../chrome/overview-completion-focus/use-lead-form-add-signals";
import { useLeadFormAddSignals } from "../../chrome/overview-completion-focus/use-lead-form-add-signals";
import { useLeadFormChrome } from "../../chrome/overview-completion-focus/use-lead-form-chrome";
import type { LeadFormWriteActions } from "../../chrome/overview-completion-focus/use-lead-form-write-actions";
import { useLeadFormWriteActions } from "../../chrome/overview-completion-focus/use-lead-form-write-actions";

export interface LeadFormEditingData {
  readonly awaitingRoleRedirect: boolean;
  readonly byPeriodData:
    { readonly section: ReportSectionReadModel; readonly readOnly: boolean } | undefined;
  readonly sectionIdForActions: string | null;
  readonly refetchSection: () => Promise<unknown>;
  readonly crossAuthors: readonly CrossAuthorRow[];
  readonly isEveryone: boolean;
  readonly activeReportId: string | null;
  readonly historyData: readonly MyHistoryEntry[] | undefined;
  readonly organizationTimeZone?: string | undefined;
}

interface UseLeadFormEditingArgs {
  readonly generation: LeadFormGeneration | null;
  readonly pinnedReportId: string | undefined;
  readonly data: LeadFormEditingData;
  readonly writePort: LeadFormWritePort;
}

// Own stages with a null status are treated as unset at submit (warned first).
// Warning and coercion derive from the same own-stage count.
function countUnsetOwnStages(payload: DraftSaveContent | null): number {
  return (payload?.stageStatuses ?? []).filter((status) => status.status == null).length;
}

interface LeadFormDraftResult {
  readonly generation: LeadFormGeneration | null;
  readonly draft: ReportSectionReadModel | null;
  readonly draftPayload: DraftSaveContent | null;
  readonly dirty: boolean;
  readonly autosave: AutosaveSnapshot;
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
  readonly savePersisted: (token: string) => Promise<DraftSaveResult>;
  readonly abandonPersisted: (token: string) => void;
  readonly saveRecovery: DraftRecovery | null;
  readonly retrySameAttempt: (token: string) => boolean;
  readonly submit: () => Promise<SubmitOutcome>;
  readonly reloadAfterConflict: () => void;
  readonly apply: (patch: DraftPatch) => void;
  readonly submitReadiness: LeadSubmitReadiness;
  readonly unsavedEdits: UnsavedEditsHandle | null;
}

export interface LeadFormEditingResult {
  readonly draft: LeadFormDraftResult;
  readonly addSignals: LeadFormAddSignals;
  readonly writeActions: LeadFormWriteActions;
  readonly unsetOwnStageCount: number;
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: Dispatch<SetStateAction<boolean>>;
  readonly isSubmitted: boolean;
  readonly selectedPeriodId: string | null;
  readonly showArchivePeriods: boolean;
  readonly setShowArchivePeriods: (next: boolean) => void;
}

function useEditingDraft({ generation, data, writePort }: UseLeadFormEditingArgs) {
  return useLeadFormDraft({
    generation,
    serverSection: data.byPeriodData?.section,
    sectionIdForActions: data.sectionIdForActions,
    serverReadOnly:
      data.awaitingRoleRedirect || (data.byPeriodData ? data.byPeriodData.readOnly : true),
    refetchSection: data.refetchSection,
    crossAuthors: data.crossAuthors,
    isEveryone: data.isEveryone,
    writePort,
  });
}

// Draft dialog lifecycle: submit-confirm, revoke, reopen, fill-from. Calls
// the draft module's submit and reads its readiness.
function useEditingWriteActions(
  draft: LeadFormDraftResult,
  { data, writePort }: UseLeadFormEditingArgs,
): LeadFormWriteActions {
  return useLeadFormWriteActions({
    generation: draft.generation,
    sectionIdForActions: data.sectionIdForActions,
    autosaveDirty: draft.autosave.dirty,
    submitReadiness: draft.submitReadiness,
    submit: draft.submit,
    version: draft.version,
    onRevoked: draft.markUnsubmitted,
    onConflict: draft.reloadAfterConflict,
    adoptServerSection: draft.adoptServerSection,
    writePort,
  });
}

// Draft engine, add-signals, write-action dialogs and page chrome are wired in
// the same order LeadForm expects; hook order must stay stable across renders.
export function useLeadFormEditing(args: UseLeadFormEditingArgs): LeadFormEditingResult {
  const { pinnedReportId, data } = args;
  const draft = useEditingDraft(args);
  const addSignals = useLeadFormAddSignals();
  const writeActions = useEditingWriteActions(draft, args);
  // Each toggle flips groupExpanded; AccordionSection mirrors it into local
  // state.
  const [groupExpanded, setGroupExpanded] = useState(true);
  // Page chrome (document title + archived-period auto-expand); only the
  // archive state returns.
  const chrome = useLeadFormChrome({
    pinnedReportId,
    activeReportId: data.activeReportId,
    byPeriodData: data.byPeriodData,
    history: data.historyData,
  });
  return {
    draft,
    addSignals,
    writeActions,
    unsetOwnStageCount: countUnsetOwnStages(draft.draftPayload),
    groupExpanded,
    setGroupExpanded,
    isSubmitted: draft.isSubmitted,
    selectedPeriodId: chrome.selectedPeriodId,
    showArchivePeriods: chrome.showArchivePeriods,
    setShowArchivePeriods: chrome.setShowArchivePeriods,
  };
}
