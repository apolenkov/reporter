"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { isLeaveApproved } from "../../../../shared/lib/leave-guard/leave-guard";
import {
  isLeadFormWriteConflict,
  LeadFormWriteError,
} from "../lead-form/lead-form-write-port/lead-form-write-port";
import type { AutosaveState } from "./autosave-types";
import type {
  AutosaveRequest,
  AutosaveSinks,
  DraftSaveContent,
  UseLeadFormAutosaveArgs,
} from "./autosave-types";
import { encodeDraftSaveComparisonKey } from "./conflict-retained-edits/draft-save-comparison-key";

export function settleFailedAttempt(request: AutosaveRequest, current: boolean): void {
  request.persistedAttempt?.settle({
    status: current ? "failed" : "obsolete",
    token: request.persistedAttempt.token,
  });
}

export function saveFailureKind(error: unknown): "rejected" | "uncertain" {
  return error instanceof LeadFormWriteError &&
    (error.kind === "restriction" || error.kind === "conflict")
    ? "rejected"
    : "uncertain";
}

export function reportAdoptedBaseline(
  sinks: AutosaveSinks,
  savedKey: string,
  source: "read" | "write",
): void {
  sinks.setFailureKind?.(undefined);
  sinks.setLastSavedKey(savedKey);
  sinks.setState(source === "write" ? "saved" : "idle");
  sinks.setLastSavedAt(source === "write" ? new Date() : null);
}

export function reportObsoleteSaveFailure(sinks: AutosaveSinks): void {
  sinks.setState((state) => (state === "saving" ? "idle" : state));
}

export function reportSaveFailure(
  error: unknown,
  options: {
    args: UseLeadFormAutosaveArgs;
    sinks: AutosaveSinks;
    contextual: boolean;
    uncertain: boolean;
    retry: boolean;
    request: AutosaveRequest;
  },
): void {
  options.sinks.setFailureKind?.(options.uncertain ? "uncertain" : saveFailureKind(error));
  options.sinks.setState("error");
  if (options.args.onConflict && isLeadFormWriteConflict(error)) {
    options.args.onConflict(options.contextual, options.request);
    return;
  }
  if (options.retry) options.sinks.rearmRetry();
  toast.error(autosaveFailureMessage(error, options.args.locale));
}

// The frozen original request is reconciled against a fresh authoritative
// read on conflict, never replayed.
export function reportOwnedFailure(
  args: UseLeadFormAutosaveArgs,
  sinks: AutosaveSinks,
  error: unknown,
): void {
  sinks.setState("error");
  if (isLeadFormWriteConflict(error)) args.onConflict?.(true);
}

export function armSaveTimer(
  callback: () => void,
  delay: number,
): { timer: NodeJS.Timeout; cancel: () => void } {
  const timer = setTimeout(callback, delay);
  return {
    timer,
    cancel: () => {
      clearTimeout(timer);
    },
  };
}

// A bare browser transport message ("Failed to fetch") is not actionable.
function autosaveFailureMessage(error: unknown, locale: AppLocale = "en"): string {
  const fallback = createTranslatorFor(locale, "headReports")("autosave.failure");
  return mutationErrorMessage(error, fallback) || fallback;
}

// A pending announcement whose edit is no longer dirty is stale (first render
// races the baseline-priming effect; undo restores saved content). Undoing a
// failed change to the confirmed baseline clears its error. Derived so the
// debounce effect never needs a synchronous setState for the reset.
function reportedAutosaveState(
  current: AutosaveState,
  armed: boolean,
  failedBaselineRestored: boolean,
): AutosaveState {
  if (armed) return current;
  if (current === "pending") return "idle";
  if (current === "error" && failedBaselineRestored) return "idle";
  return current;
}

interface AutosaveViewInput {
  readonly payload: DraftSaveContent | null;
  readonly heldKey: string | null;
  readonly lastSavedKey: string;
  readonly enabled: boolean;
  readonly reportSectionId: string | null;
  readonly autosaveState: AutosaveState;
  readonly uncertain?: boolean;
}

interface AutosaveDraftFlags {
  readonly currentPayloadMatchesSavedBaseline: boolean;
  readonly dirty: boolean;
  readonly held: boolean;
  readonly armed: boolean;
}

function autosaveDraftFlags(view: AutosaveViewInput, payloadKey: string): AutosaveDraftFlags {
  const hasPayload = payloadKey !== "";
  const currentPayloadMatchesSavedBaseline =
    hasPayload && !view.uncertain && payloadKey === view.lastSavedKey;
  const dirty = view.enabled && hasPayload && !currentPayloadMatchesSavedBaseline;
  const held = dirty && payloadKey === view.heldKey;
  const armed =
    dirty &&
    !held &&
    (!view.uncertain || payloadKey !== view.lastSavedKey) &&
    Boolean(view.reportSectionId);
  return { currentPayloadMatchesSavedBaseline, dirty, held, armed };
}

function visibleAutosaveState(
  view: AutosaveViewInput,
  payloadKey: string,
  { held, armed, dirty }: AutosaveDraftFlags,
): AutosaveState {
  if (held || (view.uncertain && payloadKey === view.lastSavedKey)) return "error";
  return reportedAutosaveState(
    view.autosaveState,
    armed,
    !dirty && view.lastSavedKey === payloadKey,
  );
}

// Render-visible save status of the current draft. A draft equal to the held
// conflict key is unsaved and waits for the Lead, so it reports an error and
// never arms the debounce.
export function autosaveDraftView(view: AutosaveViewInput): {
  payloadKey: string;
  currentPayloadMatchesSavedBaseline: boolean;
  dirty: boolean;
  armed: boolean;
  state: AutosaveState;
} {
  const payloadKey = view.payload === null ? "" : encodeDraftSaveComparisonKey(view.payload);
  const flags = autosaveDraftFlags(view, payloadKey);
  const { currentPayloadMatchesSavedBaseline, dirty, armed } = flags;
  return {
    payloadKey,
    currentPayloadMatchesSavedBaseline,
    dirty,
    armed,
    state: visibleAutosaveState(view, payloadKey, flags),
  };
}

export function useBeforeUnloadGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const handler: EventListener = (event: Event) => {
      if (isLeaveApproved()) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => {
      window.removeEventListener("beforeunload", handler);
    };
  }, [dirty]);
}
