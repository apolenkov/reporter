"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import {
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveRequest, DraftSaveContent } from "../autosave-types";
import type { SetDraftSection } from "../use-lead-form-autosave/use-server-section-reseed";
import { overlayUnfinishedRecords } from "./conflict-retained-records";
import { encodeDraftSaveComparisonKey } from "./draft-save-comparison-key";
import {
  awaitingReadFor,
  capturedEdits,
  isSettledByServer,
  latestSection,
  overlayItemTexts,
  recapturedInput,
  rememberSection,
  retainedAppliesTo,
  type RetainedEdits,
} from "./retained-edits";

type SectionHistory = RefObject<Map<string, ReportSectionReadModel>>;

interface HeldEdits {
  readonly retainedRef: RefObject<RetainedEdits | null>;
  readonly heldKeyRef: RefObject<string | null>;
  readonly heldKey: string | null;
  readonly retain: (next: RetainedEdits | null) => void;
  readonly hold: (key: string | null) => void;
  readonly release: () => void;
}

// The retained edits and the key they hold back, with their only writers. Every
// writer is a stable identity.
function useHeldEdits(): HeldEdits {
  const retainedRef = useRef<RetainedEdits | null>(null);
  const heldKeyRef = useRef<string | null>(null);
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const retain = useCallback((next: RetainedEdits | null) => {
    retainedRef.current = next;
  }, []);
  const hold = useCallback((key: string | null) => {
    heldKeyRef.current = key;
    setHeldKey(key);
  }, []);
  const release = useCallback(() => {
    retainedRef.current = null;
    heldKeyRef.current = null;
    setHeldKey(null);
  }, []);
  return { retainedRef, heldKeyRef, heldKey, retain, hold, release };
}

interface PendingInput {
  readonly acceptedVersion: number;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly payload: DraftSaveContent | null;
  readonly payloadKey: string | null;
}

function followPendingInput(
  { retainedRef, heldKeyRef, retain, hold, release }: Omit<HeldEdits, "heldKey">,
  { acceptedVersion, serverSection, payload, payloadKey }: PendingInput,
): void {
  const retained = retainedRef.current;
  if (isSettledByServer(retained, serverSection, { acceptedVersion, payloadKey })) {
    release();
    return;
  }
  if (payloadKey === heldKeyRef.current) return;
  const recaptured = recapturedInput(retained, heldKeyRef.current, payload);
  if (!recaptured) {
    release();
    return;
  }
  retain(recaptured);
  if (heldKeyRef.current !== null) hold(payloadKey);
}

function usePendingConflictInput({
  acceptedVersion,
  serverSection,
  payload,
  payloadKey,
  held: { retainedRef, heldKeyRef, retain, hold, release },
}: PendingInput & { readonly held: HeldEdits }) {
  // Editing is reconciliation only after the newer base has arrived. Until
  // then the existing hold follows the latest input through the pending read.
  useEffect(() => {
    followPendingInput(
      { retainedRef, heldKeyRef, retain, hold, release },
      { acceptedVersion, serverSection, payload, payloadKey },
    );
  }, [
    acceptedVersion,
    serverSection,
    payloadKey,
    payload,
    retainedRef,
    heldKeyRef,
    retain,
    hold,
    release,
  ]);
}

function useObservedSection(
  serverSection: ReportSectionReadModel | null | undefined,
  historyRef: SectionHistory,
  { retainedRef, retain }: HeldEdits,
) {
  useEffect(() => {
    if (serverSection) rememberSection(historyRef.current, serverSection);
    const retained = retainedRef.current;
    if (
      retained &&
      serverSection?.reportSectionId === retained.reportSectionId &&
      serverSection.version > retained.baseVersion
    )
      retain({ ...retained, awaitingNewer: false });
  }, [serverSection, historyRef, retainedRef, retain]);
}

function useCaptureFailed(
  historyRef: SectionHistory,
  payloadRef: RefObject<DraftSaveContent | null>,
  { retainedRef, retain }: HeldEdits,
) {
  return useCallback(
    (failed: AutosaveRequest) => {
      const { reportSectionId } = failed.payload;
      const base = historyRef.current.get(`${reportSectionId}:${failed.version}`);
      const previous = awaitingReadFor(retainedRef.current, reportSectionId);

      retain(capturedEdits(failed, payloadRef.current, { base, previous }));
      return latestSection(historyRef.current, reportSectionId);
    },
    [historyRef, payloadRef, retainedRef, retain],
  );
}

function useRetainedDraftSetter(
  { retainedRef, retain, hold }: HeldEdits,
  setDraftSection: SetDraftSection,
) {
  const applyRetained = useCallback(
    (section: ReportSectionReadModel | null) => {
      const retained = retainedRef.current;
      if (!section || !retainedAppliesTo(retained, section)) return section;
      if (section.version > retained.baseVersion) retain({ ...retained, awaitingNewer: false });
      const overlaid = overlayUnfinishedRecords(
        section.version > retained.baseVersion
          ? overlayItemTexts(section, retained.texts)
          : section,
        retained.records,
      );
      hold(encodeDraftSaveComparisonKey(sectionToDraftPayload(overlaid)));
      return overlaid;
    },
    [retainedRef, retain, hold],
  );

  return useCallback<SetDraftSection>(
    (next: SetStateAction<ReportSectionReadModel | null>) => {
      setDraftSection(typeof next === "function" ? next : applyRetained(next));
    },
    [applyRetained, setDraftSection],
  );
}

function useRememberSaved(historyRef: SectionHistory, { retainedRef, release }: HeldEdits) {
  return useCallback(
    (section: ReportSectionReadModel) => {
      rememberSection(historyRef.current, section);
      if (retainedRef.current?.reportSectionId === section.reportSectionId) release();
    },
    [historyRef, retainedRef, release],
  );
}

function usePayloadKey(payload: DraftSaveContent | null): string | null {
  return useMemo(
    () => (payload === null ? null : encodeDraftSaveComparisonKey(payload)),
    [payload],
  );
}

interface ConflictRetainedEdits {
  readonly capture: (failed: AutosaveRequest) => ReportSectionReadModel | undefined;
  readonly rememberSaved: (section: ReportSectionReadModel) => void;
  readonly heldKey: string | null;
  readonly setDraftSection: SetDraftSection;
}

interface ConflictRetainedArgs {
  readonly acceptedVersion: number;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly setDraftSection: SetDraftSection;
  readonly payload: DraftSaveContent | null;
}

// A conflicting save never replays the stale section, but the Lead's own item
// text and unfinished record edits stay over the authoritative section, held
// unsaved until the Lead edits or saves. Keep records before the newer revision
// arrives too: its payload may be unchanged and only refresh metadata.
export function useConflictRetainedEdits({
  acceptedVersion,
  serverSection,
  setDraftSection,
  payload,
}: ConflictRetainedArgs): ConflictRetainedEdits {
  const payloadKey = usePayloadKey(payload);
  const historyRef = useRef(new Map<string, ReportSectionReadModel>());
  const payloadRef = useRef(payload);
  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);
  const held = useHeldEdits();
  // A read and typing can share one commit. Capture that input before the
  // read releases the hold, so the following reseed still has the latest text.
  usePendingConflictInput({ acceptedVersion, serverSection, payload, payloadKey, held });
  useObservedSection(serverSection, historyRef, held);

  const capture = useCaptureFailed(historyRef, payloadRef, held);
  const setDraft = useRetainedDraftSetter(held, setDraftSection);
  const rememberSaved = useRememberSaved(historyRef, held);
  return { capture, rememberSaved, heldKey: held.heldKey, setDraftSection: setDraft };
}
