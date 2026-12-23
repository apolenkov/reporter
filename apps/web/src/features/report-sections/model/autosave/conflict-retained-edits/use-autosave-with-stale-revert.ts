"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type RefObject, useCallback, useEffect, useRef } from "react";

import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveController, AutosaveRequest } from "../autosave-types";
import { useLeadFormAutosave } from "../use-lead-form-autosave/use-lead-form-autosave";
import {
  type SaveEchoLedger,
  sectionRevision,
  type SetDraftSection,
} from "../use-lead-form-autosave/use-server-section-reseed";
import { useConflictRetainedEdits } from "./conflict-retained-edits";
import { encodeDraftSaveComparisonKey } from "./draft-save-comparison-key";

// A refused stale save reverts the draft to the last server section at once,
// whatever arrived while the save was in flight, exactly like the reseed of an
// external change; the conflict refetch then lands on a clean draft, while the
// Lead's own item text and unfinished records are retained over the next newer revision. The
// autosave controller exists only after the conflict callback, hence the refs.
interface StaleRevertArgs {
  readonly autosaveArgs: Omit<Parameters<typeof useLeadFormAutosave>[0], "onConflict">;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly ledger: SaveEchoLedger;
  readonly setDraftSection: SetDraftSection;
  readonly handleConflict: () => void;
}

interface ConflictContext {
  readonly capture: ReturnType<typeof useConflictRetainedEdits>["capture"];
  readonly latestServerSectionRef: RefObject<ReportSectionReadModel | null | undefined>;
  readonly autosaveRef: RefObject<AutosaveController | null>;
  readonly ledger: SaveEchoLedger;
  readonly setDraftSection: SetDraftSection;
  readonly handleConflict: () => void;
}

function revertToSection(
  section: ReportSectionReadModel,
  failed: AutosaveRequest | undefined,
  { ledger, autosaveRef, setDraftSection }: Omit<ConflictContext, "capture" | "handleConflict">,
): void {
  const serverDraftKey = encodeDraftSaveComparisonKey(sectionToDraftPayload(section));
  ledger.consume(serverDraftKey, sectionRevision(section));
  if (!failed || section.version > failed.version)
    autosaveRef.current?.adoptBaseline(serverDraftKey, "read");
  setDraftSection(section);
}

function useStaleSaveConflict({
  capture,
  latestServerSectionRef,
  autosaveRef,
  ledger,
  setDraftSection,
  handleConflict,
}: ConflictContext) {
  return useCallback(
    (contextualAttempt?: boolean, failed?: AutosaveRequest) => {
      const captured = !contextualAttempt && failed ? capture(failed) : undefined;
      const section = captured ?? latestServerSectionRef.current;
      if (section && !contextualAttempt) {
        const target = { latestServerSectionRef, autosaveRef, ledger, setDraftSection };
        revertToSection(section, failed, target);
      }
      handleConflict();
    },
    [capture, handleConflict, ledger, setDraftSection, latestServerSectionRef, autosaveRef],
  );
}

function rememberingOnSaved(
  rememberSaved: ReturnType<typeof useConflictRetainedEdits>["rememberSaved"],
  onSaved: StaleRevertArgs["autosaveArgs"]["onSaved"],
): NonNullable<StaleRevertArgs["autosaveArgs"]["onSaved"]> {
  return (...saved) => {
    rememberSaved(saved[0]);
    return (
      onSaved?.(...saved) ?? {
        savedKey: encodeDraftSaveComparisonKey(sectionToDraftPayload(saved[0])),
        queuedPayload: saved[2],
      }
    );
  };
}

function useLatestRefs(serverSection: ReportSectionReadModel | null | undefined) {
  const latestServerSectionRef = useRef<ReportSectionReadModel | null | undefined>(null);
  const autosaveRef = useRef<AutosaveController | null>(null);
  useEffect(() => {
    latestServerSectionRef.current = serverSection;
  });
  return { latestServerSectionRef, autosaveRef };
}

function useRetainedConflict(
  { autosaveArgs, serverSection, ledger, setDraftSection, handleConflict }: StaleRevertArgs,
  refs: ReturnType<typeof useLatestRefs>,
) {
  const retained = useConflictRetainedEdits({
    acceptedVersion: autosaveArgs.version,
    serverSection,
    setDraftSection,
    payload: autosaveArgs.payload,
  });
  const handleSaveConflict = useStaleSaveConflict({
    ...refs,
    capture: retained.capture,
    ledger,
    setDraftSection: retained.setDraftSection,
    handleConflict,
  });
  return { retained, handleSaveConflict };
}

interface StaleRevertResult {
  autosave: AutosaveController & {
    retrySameAttempt: (token: string) => boolean;
    isRecoveryBlocked: () => boolean;
  };
  setDraftSection: SetDraftSection;
}

export function useAutosaveWithStaleRevert(args: StaleRevertArgs): StaleRevertResult {
  const { autosaveArgs, serverSection } = args;
  const refs = useLatestRefs(serverSection);
  const { retained, handleSaveConflict } = useRetainedConflict(args, refs);
  const autosave = useLeadFormAutosave({
    ...autosaveArgs,
    heldKey: retained.heldKey,
    onConflict: handleSaveConflict,
    onUncertainWrite: retained.capture,
    onSaved: rememberingOnSaved(retained.rememberSaved, autosaveArgs.onSaved),
  });
  const { autosaveRef } = refs;
  useEffect(() => {
    autosaveRef.current = autosave;
  });
  return { autosave, setDraftSection: retained.setDraftSection };
}
