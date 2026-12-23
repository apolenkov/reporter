"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useCallback, useMemo, useState } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import type { DraftStageMemory } from "../../draft-stage-memory";
import type { LeadFormGeneration } from "../../lead-form/lead-form-generation";
import type { LeadFormWritePort } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { useLeadFormStageMemory } from "../../lead-form/lead-form-write-port/use-draft-stage-memory";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveController } from "../autosave-types";
import type { AutosaveSaveReceipt, DraftSaveContent } from "../autosave-types";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import { useAutosaveWithStaleRevert } from "../conflict-retained-edits/use-autosave-with-stale-revert";
import { useSaveEchoLedger, useSaveEchoRecorder } from "./use-save-echo-recorder";
import {
  type SaveEchoLedger,
  sectionRevision,
  type SetDraftSection,
  useServerSectionReseed,
} from "./use-server-section-reseed";

export interface UseDraftServerSyncResult {
  autosave: AutosaveController & {
    retrySameAttempt: (token: string) => boolean;
    isRecoveryBlocked: () => boolean;
  };
  lastSaveReceipt: AutosaveSaveReceipt | null;
  receiptScope: string;
  stageMemory: DraftStageMemory;
  adoptServerSection: (section: ReportSectionReadModel) => void;
}

interface DraftServerSyncArgs {
  readonly generation: LeadFormGeneration | null;
  readonly receiptScope: string;
  readonly writePort: LeadFormWritePort;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly reportSectionId: string | null;
  readonly payload: DraftSaveContent | null;
  readonly enabled: boolean;
  readonly version: number;
  readonly localOnlyRows: number;
  readonly setVersionSafe: (next: number) => void;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly setIsSubmitted: Dispatch<SetStateAction<boolean>>;
  readonly setDraftSection: SetDraftSection;
  readonly handleConflict: () => void;
  /** Hears the section a write stored, before any read brings it back. */
  readonly onSectionWritten?: ((section: ReportSectionReadModel) => void) | undefined;
}

function useSyncStores(generation: LeadFormGeneration | null) {
  const locale = useAppLocale();
  const stageMemory = useLeadFormStageMemory(generation); // reset per generation
  const ledger = useSaveEchoLedger();
  const [lastSaveReceipt, setLastSaveReceipt] = useState<AutosaveSaveReceipt | null>(null);
  return { locale, stageMemory, ledger, lastSaveReceipt, setLastSaveReceipt };
}

type AutosaveArguments = Parameters<typeof useAutosaveWithStaleRevert>[0]["autosaveArgs"];

function draftAutosaveArgs(
  args: DraftServerSyncArgs,
  locale: AutosaveArguments["locale"],
  onSaved: NonNullable<AutosaveArguments["onSaved"]>,
): AutosaveArguments {
  const { writePort, reportSectionId, payload, enabled, localOnlyRows, version } = args;
  return {
    writePort,
    reportSectionId,
    payload,
    enabled,
    localOnlyRows,
    version,
    locale,
    onVersionChange: args.setVersionSafe,
    onSaved,
  };
}

function useSyncedAutosave(args: DraftServerSyncArgs, stores: ReturnType<typeof useSyncStores>) {
  const { serverSection, payload, localOnlyRows, setDraftSection, handleConflict } = args;
  const { ledger } = stores;
  const onSaved = useSaveEchoRecorder({ ...args, ...stores });
  const { autosave, setDraftSection: setDraftWithRetained } = useAutosaveWithStaleRevert({
    serverSection,
    ledger,
    setDraftSection,
    handleConflict,
    autosaveArgs: draftAutosaveArgs(args, stores.locale, onSaved),
  });
  useServerSectionReseed({
    serverSection,
    hasLocalEdits:
      (payload !== null && !autosave.currentPayloadMatchesSavedBaseline) || localOnlyRows > 0,
    ledger,
    acceptVersion: args.acceptVersion,
    autosave,
    setIsSubmitted: args.setIsSubmitted,
    setDraftSection: setDraftWithRetained,
    handleConflict,
  });
  return autosave;
}

interface AdoptionArgs {
  readonly autosave: UseDraftServerSyncResult["autosave"];
  readonly ledger: SaveEchoLedger;
  readonly stageMemory: DraftStageMemory;
  readonly onSectionWritten: DraftServerSyncArgs["onSectionWritten"];
  readonly setDraftSection: SetDraftSection;
  readonly setIsSubmitted: Dispatch<SetStateAction<boolean>>;
}

// On adoption a failed persistence keeps the previous default: `recall` skips
// a pending choice.
function useAdoptServerSection({
  autosave,
  ledger,
  stageMemory,
  onSectionWritten,
  setDraftSection,
  setIsSubmitted,
}: AdoptionArgs): (section: ReportSectionReadModel) => void {
  return useCallback(
    (section: ReportSectionReadModel) => {
      if (autosave.isRecoveryBlocked()) return;
      // An adopted section carries no draft-save row mapping, so only records
      // whose own id it already holds can confirm their pending choice.
      stageMemory.confirmPersisted(section);
      onSectionWritten?.(section);
      const savedKey = encodeDraftSaveComparisonKey(sectionToDraftPayload(section));
      ledger.consume(savedKey, sectionRevision(section));
      autosave.adoptBaseline(savedKey, "write");
      setIsSubmitted(section.status === "submitted");
      setDraftSection(section);
    },
    [autosave, ledger, onSectionWritten, setDraftSection, setIsSubmitted, stageMemory],
  );
}

// Both directions of the server conversation: autosave writes out, and the
// reseed effect re-bases the draft when a new server section arrives.
export function useDraftServerSync(args: DraftServerSyncArgs): UseDraftServerSyncResult {
  const { receiptScope, setDraftSection, setIsSubmitted } = args;
  const stores = useSyncStores(args.generation);
  const { stageMemory, ledger, lastSaveReceipt } = stores;
  const autosave = useSyncedAutosave(args, stores);
  const adoptServerSection = useAdoptServerSection({
    autosave,
    ledger,
    stageMemory,
    onSectionWritten: args.onSectionWritten,
    setDraftSection,
    setIsSubmitted,
  });

  return useMemo(
    () => ({
      autosave,
      lastSaveReceipt,
      receiptScope,
      stageMemory,
      adoptServerSection,
    }),
    [adoptServerSection, autosave, lastSaveReceipt, receiptScope, stageMemory],
  );
}
