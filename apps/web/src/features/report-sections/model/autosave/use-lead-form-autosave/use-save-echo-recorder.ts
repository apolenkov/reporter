import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useCallback, useMemo, useRef } from "react";

import type { DraftStageMemory } from "../../draft-stage-memory";
import { leadFormGenerationOf } from "../../lead-form/lead-form-generation";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type {
  AutosaveSaveReceipt,
  DraftSaveContent,
  UseLeadFormAutosaveArgs,
} from "../autosave-types";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import {
  type PendingSaveEcho,
  reconcileSavedIdentities,
  reconcileSavedPayloadIdentities,
  savedRecordIdentityPairs,
} from "../lead-form-draft-reconcile/lead-form-draft-reconcile";
import type { SaveEchoLedger, SetDraftSection } from "./use-server-section-reseed";

function withoutEcho(
  echoes: readonly PendingSaveEcho[],
  serverDraftKey: string,
): PendingSaveEcho[] {
  return echoes.filter((pending) => pending.serverDraftKey !== serverDraftKey);
}

export function useSaveEchoLedger(): SaveEchoLedger {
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

interface SaveAttemptIdentity {
  readonly token: string | undefined;
  readonly expectedVersion: number;
}

interface StoredSave {
  readonly savedSection: ReportSectionReadModel;
  readonly persistedPayload: DraftSaveContent;
  readonly savedPayload: DraftSaveContent;
}

// The save's row mapping is what ties a pending stage choice to its own
// record; the accepted section is the authority on what it now carries.
function confirmSavedStageChoices(
  stageMemory: DraftStageMemory,
  { savedSection, persistedPayload, savedPayload }: StoredSave,
): void {
  stageMemory.confirmPersisted(savedSection, [
    ...savedRecordIdentityPairs(persistedPayload.items, savedPayload.items),
    ...savedRecordIdentityPairs(persistedPayload.risks, savedPayload.risks),
    ...savedRecordIdentityPairs(persistedPayload.decisions, savedPayload.decisions),
  ]);
}

function frozenItems(section: ReportSectionReadModel) {
  return Object.freeze(
    section.items.map((item) =>
      Object.freeze({
        ...item,
        stageNames: Object.freeze([...item.stageNames]),
      }),
    ),
  );
}

function nextSaveReceipt(
  { savedSection, persistedPayload, savedPayload }: StoredSave,
  scope: string,
  attempt: SaveAttemptIdentity | undefined,
) {
  return (current: AutosaveSaveReceipt | null): AutosaveSaveReceipt => ({
    sequence: (current?.sequence ?? 0) + 1,
    scope,
    generation: leadFormGenerationOf(savedSection),
    reportSectionId: savedSection.reportSectionId,
    version: savedSection.version,
    attemptToken: attempt?.token,
    expectedVersion: attempt?.expectedVersion,
    submittedPayload: structuredClone(persistedPayload),
    persistedRisks: structuredClone(savedSection.risks),
    persistedDecisions: structuredClone(savedSection.decisions),
    persistedItems: frozenItems(savedSection),
    itemIdentities: savedRecordIdentityPairs(persistedPayload.items, savedPayload.items),
  });
}

function reconciledQueuedPayload(
  queuedPayload: DraftSaveContent | null,
  { savedPayload, persistedPayload }: StoredSave,
): DraftSaveContent | null {
  return queuedPayload === null
    ? null
    : reconcileSavedPayloadIdentities(queuedPayload, savedPayload, persistedPayload);
}

type SaveEchoRecorder = NonNullable<UseLeadFormAutosaveArgs["onSaved"]>;

export function useSaveEchoRecorder(args: SaveEchoRecorderArgs): SaveEchoRecorder {
  const { ledger, setDraftSection, setLastSaveReceipt, receiptScope, stageMemory } = args;
  const { onSectionWritten } = args;
  return useCallback(
    (
      savedSection: ReportSectionReadModel,
      persistedPayload: DraftSaveContent,
      queuedPayload: DraftSaveContent | null,
      attempt?: SaveAttemptIdentity,
    ) => {
      onSectionWritten?.(savedSection);
      const savedPayload = sectionToDraftPayload(savedSection);
      const stored = { savedSection, persistedPayload, savedPayload };
      confirmSavedStageChoices(stageMemory, stored);
      const serverDraftKey = encodeDraftSaveComparisonKey(savedPayload);
      ledger.record({ persistedPayload, savedSection, serverDraftKey });
      setLastSaveReceipt(nextSaveReceipt(stored, receiptScope, attempt));
      setDraftSection(reconcileOnSave(savedSection, persistedPayload));
      return {
        savedKey: serverDraftKey,
        queuedPayload: reconciledQueuedPayload(queuedPayload, stored),
      };
    },
    [ledger, onSectionWritten, receiptScope, setDraftSection, setLastSaveReceipt, stageMemory],
  );
}
