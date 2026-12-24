"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useEffect } from "react";

import {
  countLocalOnlyRows,
  sectionToDraftPayload,
} from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveController } from "../autosave-types";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import {
  classifyReseed,
  type PendingSaveEcho,
  reconcileSavedIdentities,
  reconcileServerRecordMetadata,
} from "../lead-form-draft-reconcile/lead-form-draft-reconcile";

export type SetDraftSection = Dispatch<SetStateAction<ReportSectionReadModel | null>>;

// The echoes of our own writes, plus the last server key we re-based on.
// Mutation stays inside the owning hook so no caller writes through a ref.
export interface SaveEchoLedger {
  readonly lastKey: () => string | null;
  readonly lastRevision: () => string | null;
  readonly find: (serverDraftKey: string) => PendingSaveEcho | undefined;
  readonly record: (echo: PendingSaveEcho) => void;
  readonly consume: (serverDraftKey: string, revision: string) => void;
}

export function sectionRevision(section: ReportSectionReadModel): string {
  return `${section.reportSectionId}:${section.version}`;
}

interface DeliveredRevision {
  readonly key: string;
  readonly revision: string;
}

function findExactSaveEcho(
  ledger: SaveEchoLedger,
  { key, revision }: DeliveredRevision,
  sameSection: boolean,
): PendingSaveEcho | undefined {
  const candidate = ledger.find(key);
  return sameSection && candidate && sectionRevision(candidate.savedSection) === revision
    ? candidate
    : undefined;
}

function reconcileWithEcho(echo: PendingSaveEcho) {
  return (current: ReportSectionReadModel | null) => {
    if (!current) return current;
    const reconciled = reconcileSavedIdentities(current, echo.savedSection, echo.persistedPayload);
    const currentKey = encodeDraftSaveComparisonKey(sectionToDraftPayload(reconciled));
    return currentKey === echo.serverDraftKey && countLocalOnlyRows(reconciled) === 0
      ? echo.savedSection
      : reconciled;
  };
}

// An unsettled original write keeps the draft frozen; once the server has
// answered with a conflict the authoritative section may be shown again, while
// the lead's submitted input stays in the owning editor.
function recoveryBlocked(autosave: AutosaveController): boolean {
  return (autosave.isRecoveryBlocked?.() ?? false) && autosave.recovery?.phase !== "reconciliation";
}

interface LocalDraftState {
  readonly autosave: AutosaveController;
  // "Local edits exist": the payload difference OR a partially typed row the
  // payload cannot carry. A server reseed must report those instead of
  // replacing the draft without a word.
  readonly hasLocalEdits: boolean;
  readonly ledger: SaveEchoLedger;
}

function inFlightForSection(
  { autosave, hasLocalEdits, ledger }: LocalDraftState,
  section: ReportSectionReadModel,
): boolean {
  return Boolean(
    autosave.isInFlight &&
    hasLocalEdits &&
    ledger.lastRevision()?.startsWith(`${section.reportSectionId}:`),
  );
}

function refreshBaselineForNewRevision(
  ledger: SaveEchoLedger,
  autosave: AutosaveController,
  { key, revision }: DeliveredRevision,
) {
  if (ledger.lastRevision() === revision) return;
  ledger.consume(key, revision);
  if (autosave.lastFailureKind === "uncertain") autosave.primeBaseline(key);
}

interface ServerSectionReseedArgs extends LocalDraftState {
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly setIsSubmitted: Dispatch<SetStateAction<boolean>>;
  readonly setDraftSection: SetDraftSection;
  readonly handleConflict: () => void;
}

function classifyDelivery(
  { ledger, hasLocalEdits }: LocalDraftState,
  serverSection: ReportSectionReadModel,
) {
  const key = encodeDraftSaveComparisonKey(sectionToDraftPayload(serverSection));
  const revision = sectionRevision(serverSection);
  const sameSection =
    ledger.lastRevision()?.startsWith(`${serverSection.reportSectionId}:`) ?? false;
  const saveEcho = findExactSaveEcho(ledger, { key, revision }, sameSection);
  // A section submitted elsewhere takes no more saves, so local edits cannot
  // stay in the draft even when its content did not change.
  const closed = hasLocalEdits && serverSection.status !== "draft";
  const trigger = classifyReseed(key, sameSection && !closed ? ledger.lastKey() : null, {
    dirty: hasLocalEdits && sameSection,
    isSaveEcho: saveEcho !== undefined,
  });
  return { key, revision, saveEcho, trigger };
}

interface ReseedWrites extends LocalDraftState {
  readonly setDraftSection: SetDraftSection;
  readonly handleConflict: () => void;
}

function rebaseDraft(
  { ledger, autosave, setDraftSection, handleConflict, hasLocalEdits }: ReseedWrites,
  serverSection: ReportSectionReadModel,
): void {
  const delivery = classifyDelivery({ ledger, autosave, hasLocalEdits }, serverSection);
  const { key, revision, saveEcho, trigger } = delivery;
  if (trigger === "unchanged") {
    refreshBaselineForNewRevision(ledger, autosave, { key, revision });
    // Reviewer feedback lands without moving the section version, so the merge
    // runs on every delivery. It returns the current object unchanged when
    // nothing differs, which keeps this idempotent instead of re-rendering.
    setDraftSection((current) => reconcileServerRecordMetadata(current, serverSection));
    return;
  }

  ledger.consume(key, revision);
  if (trigger === "save-echo" && saveEcho) {
    // A child may patch the draft on the receipt before this parent's effect
    // runs. Reconcile against current state even if this render was clean.
    autosave.primeBaseline(key);
    setDraftSection(reconcileWithEcho(saveEcho));
    return;
  }
  if (trigger === "external-dirty") handleConflict();
  autosave.adoptBaseline(key, "read");
  setDraftSection(serverSection);
}

// Server-section arrival re-bases the local draft engine (version, submitted
// flag, baseline) — an external-data sync, hence the state writes in an effect.
export function useServerSectionReseed({
  serverSection,
  hasLocalEdits,
  ledger,
  acceptVersion,
  autosave,
  setIsSubmitted,
  setDraftSection,
  handleConflict,
}: ServerSectionReseedArgs): void {
  useEffect(() => {
    const local = { autosave, hasLocalEdits, ledger };
    if (!serverSection || recoveryBlocked(autosave) || inFlightForSection(local, serverSection))
      return;
    if (!acceptVersion(serverSection.reportSectionId, serverSection.version)) {
      return;
    }
    setIsSubmitted(serverSection.status === "submitted");
    rebaseDraft({ ...local, setDraftSection, handleConflict }, serverSection);
  }, [
    acceptVersion,
    autosave,
    hasLocalEdits,
    handleConflict,
    ledger,
    serverSection,
    setDraftSection,
    setIsSubmitted,
  ]);
}
