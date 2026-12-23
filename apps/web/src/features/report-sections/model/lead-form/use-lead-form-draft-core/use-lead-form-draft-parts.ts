"use client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { useAppLocale } from "../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../../shared/lib/errors/mutation-error-message";
import type { BeginConflict } from "../../autosave/unsaved-edits/use-unsaved-edits";
import type { DraftSaveContent } from "../../lead-form-2/lead-section-draft-payload";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import {
  buildLeadSubmitPayload,
  unfinishedDraftRecords,
} from "../../lead-form-2/lead-submit-payload";
import { applyDraftPatch, type DraftPatch } from "../draft/lead-form-draft-patch";
import { type LeadFormGeneration, leadFormGenerationOf } from "../lead-form-generation";
import type { SubmitOutcome } from "../lead-form-submit-context";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { isLeadFormWriteConflict } from "../lead-form-write-port/lead-form-write-port";
import {
  type LeadFormOutcomeActions,
  useLeadFormOutcomeCoordinator,
} from "./use-lead-form-outcome-coordinator";

// Ref mirror of the optimistic-lock version so submit reads the current value
// without re-creating itself on every autosave bump.
export function useDraftVersion(sectionId: string | null): {
  version: number;
  versionRef: RefObject<number>;
  setVersionSafe: (next: number) => void;
  acceptVersion: (candidateSectionId: string, next: number) => boolean;
} {
  const [version, setVersion] = useState(1);
  const versionRef = useRef(1);
  const acceptedRef = useRef<{ sectionId: string | null; version: number }>({
    sectionId: null,
    version: 1,
  });
  const acceptVersion = useCallback((candidateSectionId: string, next: number) => {
    const accepted = acceptedRef.current;
    if (accepted.sectionId === candidateSectionId && next < accepted.version) {
      return false;
    }
    acceptedRef.current = { sectionId: candidateSectionId, version: next };
    versionRef.current = next;
    setVersion(next);
    return true;
  }, []);
  const setVersionSafe = useCallback(
    (next: number) => {
      if (sectionId !== null) acceptVersion(sectionId, next);
    },
    [acceptVersion, sectionId],
  );
  return { version, versionRef, setVersionSafe, acceptVersion };
}

// Capture the committed activation, so returning to the same section is distinct.
export function useGenerationCapture(
  generation: LeadFormGeneration | null,
): () => (() => boolean) | null {
  const scope = useMemo(() => ({ generation }), [generation]);
  const liveScope = useRef<{ generation: LeadFormGeneration | null } | null>(null);
  useEffect(() => {
    liveScope.current = scope;
    return () => {
      liveScope.current = null;
    };
  }, [scope]);
  return useCallback(() => {
    return liveScope.current === scope ? () => liveScope.current === scope : null;
  }, [scope]);
}

// Records the draft before the refetch replaces it. The conflict belongs to its
// section, so an answer that comes after navigation cannot reach another one.
export function useConflictReload(
  refetchSection: () => Promise<unknown>,
  captureGeneration: ReturnType<typeof useGenerationCapture>,
  beginConflict: BeginConflict,
): () => void {
  return useCallback(() => {
    if (!captureGeneration()) return;
    const settle = beginConflict();
    refetchSection().then(
      (version) => {
        settle({ status: "done", version: typeof version === "number" ? version : 0 });
      },
      () => {
        settle({ status: "failed" });
      },
    );
  }, [beginConflict, captureGeneration, refetchSection]);
}

export function useDraftPayload(
  draftSection: ReportSectionReadModel | null,
): DraftSaveContent | null {
  const draftPayload = useMemo(
    () => (draftSection ? sectionToDraftPayload(draftSection) : null),
    [draftSection],
  );
  return draftPayload;
}

function submitErrorMessage(error: unknown, locale: "ru" | "en"): string {
  // A bare browser transport message ("Failed to fetch") is not actionable.
  const fallback = createTranslatorFor(locale, "leadHeader")("toasts.submitFailed");
  return mutationErrorMessage(error, fallback) || fallback;
}

export function useGenerationBoundApply(
  generation: LeadFormGeneration | null,
  setDraftSection: Dispatch<SetStateAction<ReportSectionReadModel | null>>,
  isOutcomeLocked: () => boolean,
): (patch: DraftPatch) => void {
  return useCallback(
    (patch: DraftPatch) => {
      if (isOutcomeLocked()) return;
      setDraftSection((current) =>
        current !== null && generation !== null && leadFormGenerationOf(current) === generation
          ? applyDraftPatch(current, patch)
          : current,
      );
    },
    [generation, isOutcomeLocked, setDraftSection],
  );
}

interface DraftSubmitArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly sectionIdForActions: string | null;
  readonly draftPayload: ReturnType<typeof useDraftPayload>;
  readonly draftGeneration: LeadFormGeneration | null;
  readonly versionRef: RefObject<number>;
  readonly isOutcomeLocked: () => boolean;
  readonly captureGeneration: ReturnType<typeof useGenerationCapture>;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly handleConflict: () => void;
  readonly setIsSubmitted: Dispatch<SetStateAction<boolean>>;
}

export function useDraftSubmit({
  writePort,
  generation,
  sectionIdForActions,
  draftPayload,
  draftGeneration,
  versionRef,
  isOutcomeLocked,
  captureGeneration,
  acceptVersion,
  handleConflict,
  setIsSubmitted,
}: DraftSubmitArgs): () => Promise<SubmitOutcome> {
  const locale = useAppLocale();
  return useCallback(async (): Promise<SubmitOutcome> => {
    if (isOutcomeLocked()) return "not-ready";
    if (!draftPayload) return "no-draft";
    // Readiness names each unfinished record; a submission never drops one.
    if (unfinishedDraftRecords(draftPayload, locale).length > 0) return "not-ready";
    const isCurrent = captureGeneration();
    if (
      !isCurrent ||
      draftGeneration !== generation ||
      draftPayload.reportSectionId !== sectionIdForActions
    )
      return "not-ready";
    try {
      const saved = await writePort.submit(
        buildLeadSubmitPayload(draftPayload, versionRef.current),
      );
      if (
        !isCurrent() ||
        saved.reportSectionId !== draftPayload.reportSectionId ||
        !acceptVersion(saved.reportSectionId, saved.version)
      )
        return "not-ready";
      setIsSubmitted(true);
      return "submitted";
    } catch (error: unknown) {
      if (!isCurrent()) return "not-ready";
      if (isLeadFormWriteConflict(error)) {
        handleConflict();
        return "conflict";
      }
      toast.error(submitErrorMessage(error, locale));
      return "error";
    }
  }, [
    acceptVersion,
    captureGeneration,
    draftPayload,
    draftGeneration,
    generation,
    handleConflict,
    isOutcomeLocked,
    locale,
    setIsSubmitted,
    sectionIdForActions,
    versionRef,
    writePort,
  ]);
}

export function useOutcomeActions(
  coordinator: ReturnType<typeof useLeadFormOutcomeCoordinator>,
): LeadFormOutcomeActions {
  return useMemo<LeadFormOutcomeActions>(
    () => ({
      pending: coordinator.pending,
      canExecute: coordinator.canExecute,
      blockedReason: coordinator.blockedReason,
      resolve: coordinator.resolve,
      restore: coordinator.restore,
      promote: coordinator.promote,
    }),
    [coordinator],
  );
}
