"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useCallback, useMemo, useRef, useState } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import type { DraftStageMemory } from "../../draft-stage-memory";
import {
  type LeadFormGeneration,
  leadFormGenerationOf,
} from "../../lead-form/lead-form-generation";
import type { LeadFormWritePort } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { useLeadFormStageMemory } from "../../lead-form/lead-form-write-port/use-draft-stage-memory";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveController } from "../autosave-types";
import type { AutosaveSaveReceipt, DraftSaveContent } from "../autosave-types";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import {
  type PendingSaveEcho,
  reconcileSavedIdentities,
  reconcileSavedPayloadIdentities,
  savedRecordIdentityPairs,
} from "../conflict-retained-edits/lead-form-draft-reconcile";
import { useAutosaveWithStaleRevert } from "../conflict-retained-edits/use-autosave-with-stale-revert";
import { useLeadFormAutosave } from "./use-lead-form-autosave";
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

function withoutEcho(
  echoes: readonly PendingSaveEcho[],
  serverDraftKey: string,
): PendingSaveEcho[] {
  return echoes.filter((pending) => pending.serverDraftKey !== serverDraftKey);
}

function useSaveEchoLedger(): SaveEchoLedger {
  const echoesRef = useRef<readonly PendingSaveEcho[]>([]);
  const lastKeyRef = useRef<string | null>(null);
  const lastRevisionRef = useRef<string | null>(null);
  return useMemo(
    () => ({
      lastKey: () => lastKeyRef.current,
      lastRevision: () => lastRevisionRef.current,
      find: (serverDraftKey) =>
        echoesRef.current.find((pending) => pending.serverDraftKey === serverDraftKey),
      record: (echo) => {
        echoesRef.current = [...withoutEcho(echoesRef.current, echo.serverDraftKey), echo];
      },
      consume: (serverDraftKey, revision) => {
        lastKeyRef.current = serverDraftKey;
        lastRevisionRef.current = revision;
        echoesRef.current = withoutEcho(echoesRef.current, serverDraftKey);
      },
    }),
    [],
  );
}

function reconcileOnSave(savedSection: ReportSectionReadModel, persistedPayload: DraftSaveContent) {
  return (current: ReportSectionReadModel | null) =>
    current?.reportSectionId === savedSection.reportSectionId
      ? reconcileSavedIdentities(current, savedSection, persistedPayload)
      : current;
}

interface SaveEchoRecorderArgs {
  readonly ledger: SaveEchoLedger;
  readonly setDraftSection: SetDraftSection;
  readonly setLastSaveReceipt: Dispatch<SetStateAction<AutosaveSaveReceipt | null>>;
  readonly receiptScope: string;
  readonly stageMemory: DraftStageMemory;
  readonly onSectionWritten?: ((section: ReportSectionReadModel) => void) | undefined;
}

function useSaveEchoRecorder(args: SaveEchoRecorderArgs) {
  const { ledger, setDraftSection, setLastSaveReceipt, receiptScope, stageMemory } = args;
  const { onSectionWritten } = args;
  return useCallback(
    (
      savedSection: ReportSectionReadModel,
      persistedPayload: DraftSaveContent,
      queuedPayload: DraftSaveContent | null,
      attempt?: Parameters<NonNullable<Parameters<typeof useLeadFormAutosave>[0]["onSaved"]>>[3],
    ) => {
      onSectionWritten?.(savedSection);
      const savedPayload = sectionToDraftPayload(savedSection);
      // The save's row mapping is what ties a pending stage choice to its own
      // record; the accepted section is the authority on what it now carries.
      stageMemory.confirmPersisted(savedSection, [
        ...savedRecordIdentityPairs(persistedPayload.items, savedPayload.items),
        ...savedRecordIdentityPairs(persistedPayload.risks, savedPayload.risks),
        ...savedRecordIdentityPairs(persistedPayload.decisions, savedPayload.decisions),
      ]);
      const serverDraftKey = encodeDraftSaveComparisonKey(savedPayload);
      ledger.record({ persistedPayload, savedSection, serverDraftKey });
      setLastSaveReceipt((current) => ({
        sequence: (current?.sequence ?? 0) + 1,
        scope: receiptScope,
        generation: leadFormGenerationOf(savedSection),
        reportSectionId: savedSection.reportSectionId,
        version: savedSection.version,
        attemptToken: attempt?.token,
        expectedVersion: attempt?.expectedVersion,
        submittedPayload: structuredClone(persistedPayload),
        persistedRisks: structuredClone(savedSection.risks),
        persistedDecisions: structuredClone(savedSection.decisions),
        persistedItems: Object.freeze(
          savedSection.items.map((item) =>
            Object.freeze({
              ...item,
              stageNames: Object.freeze([...item.stageNames]),
            }),
          ),
        ),
        itemIdentities: savedRecordIdentityPairs(persistedPayload.items, savedPayload.items),
      }));
      setDraftSection(reconcileOnSave(savedSection, persistedPayload));
      return {
        savedKey: serverDraftKey,
        queuedPayload:
          queuedPayload === null
            ? null
            : reconcileSavedPayloadIdentities(queuedPayload, savedPayload, persistedPayload),
      };
    },
    [ledger, onSectionWritten, receiptScope, setDraftSection, setLastSaveReceipt, stageMemory],
  );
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

// Both directions of the server conversation: autosave writes out, and the
// reseed effect re-bases the draft when a new server section arrives.
// On adoption a failed persistence keeps the previous default: `recall` skips
// a pending choice.
export function useDraftServerSync({
  generation,
  receiptScope,
  writePort,
  serverSection,
  reportSectionId,
  payload,
  enabled,
  version,
  localOnlyRows,
  setVersionSafe,
  acceptVersion,
  setIsSubmitted,
  setDraftSection,
  handleConflict,
  onSectionWritten,
}: DraftServerSyncArgs): UseDraftServerSyncResult {
  const locale = useAppLocale();
  const stageMemory = useLeadFormStageMemory(generation); // reset per generation
  const ledger = useSaveEchoLedger();
  const [lastSaveReceipt, setLastSaveReceipt] = useState<AutosaveSaveReceipt | null>(null);
  const { autosave, setDraftSection: setDraftWithRetained } = useAutosaveWithStaleRevert({
    serverSection,
    ledger,
    setDraftSection,
    handleConflict,
    autosaveArgs: {
      writePort,
      reportSectionId,
      payload,
      enabled,
      localOnlyRows,
      version,
      locale,
      onVersionChange: setVersionSafe,
      onSaved: useSaveEchoRecorder({
        ledger,
        setDraftSection,
        setLastSaveReceipt,
        receiptScope,
        stageMemory,
        onSectionWritten,
      }),
    },
  });
  useServerSectionReseed({
    serverSection,
    hasLocalEdits:
      (payload !== null && !autosave.currentPayloadMatchesSavedBaseline) || localOnlyRows > 0,
    ledger,
    acceptVersion,
    autosave,
    setIsSubmitted,
    setDraftSection: setDraftWithRetained,
    handleConflict,
  });
  const adoptServerSection = useCallback(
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
