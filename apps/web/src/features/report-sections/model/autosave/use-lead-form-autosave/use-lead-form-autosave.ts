"use client";

import { useEffect, useState } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import { autosaveDraftView, useBeforeUnloadGuard } from "../autosave-effects";
import { createAutosaveEngine } from "../autosave-live-state";
import { useSaveDraftMutation } from "../autosave-mutation";
import type {
  AutosaveController,
  AutosaveRecovery,
  AutosaveState,
  UseLeadFormAutosaveArgs,
} from "../autosave-types";

const DEFAULT_DEBOUNCE_MS = 5000;

function recoveryAutosaveState(
  recovery: AutosaveRecovery | null,
  state: AutosaveState,
): AutosaveState {
  if (!recovery) return state;
  return recovery.phase === "pending" ? "saving" : "error";
}

// Thin React wiring: render-visible state lives here, every mutable
// live value and save rule lives behind the engine's operations.
export function useLeadFormAutosave(args: UseLeadFormAutosaveArgs): AutosaveController & {
  retrySameAttempt: (token: string) => boolean;
  isRecoveryBlocked: () => boolean;
} {
  const locale = useAppLocale();
  const resolvedArgs = args.locale === undefined ? { ...args, locale } : args;
  const [recovery, setRecovery] = useState<AutosaveRecovery | null>(null);
  const [autosaveState, setAutosaveState] = useState<AutosaveState>("idle");
  const [lastFailureKind, setFailureKind] = useState<"rejected" | "uncertain">();
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [queuedRetryRevision, setQueuedRetryRevision] = useState(0);
  // Mirrors the engine's saved baseline so render computes `dirty` from
  // state, never by reading the engine during render.
  const [lastSavedKey, setLastSavedKey] = useState("");
  const [engine] = useState(() =>
    createAutosaveEngine(resolvedArgs, {
      setState: setAutosaveState,
      setRecovery,
      setFailureKind,
      setLastSavedAt,
      setLastSavedKey,
      rearmRetry: () => setQueuedRetryRevision((revision) => revision + 1),
    }),
  );
  const { enabled, reportSectionId, initialSavedKey = null } = args;
  const saveDraft = useSaveDraftMutation({
    writePort: args.writePort,
    onSuccess: engine.onSaveSuccess,
    onError: engine.onSaveError,
  });

  // No dep array on purpose: every commit must re-stamp the live values.
  useEffect(() => {
    engine.stamp(resolvedArgs, saveDraft);
  });
  useEffect(() => engine.dispose, [engine]);

  // Lets the LeadForm say "this freshly-loaded server payload is already
  // saved", so the user does not see a dirty state on initial render.
  useEffect(() => {
    if (initialSavedKey !== null) engine.primeBaseline(initialSavedKey);
  }, [engine, initialSavedKey]);

  const view = autosaveDraftView({
    payload: args.payload,
    heldKey: args.heldKey ?? null,
    lastSavedKey,
    enabled,
    reportSectionId,
    autosaveState,
    uncertain: lastFailureKind === "uncertain",
  });
  const debounceMs = args.debounceMs ?? DEFAULT_DEBOUNCE_MS;

  // Every effect dep must be a primitive or a stable identity — never the args
  // object — or an unrelated re-render restarts the timer and stretches the
  // debounce window indefinitely.
  // armDebounce announces "pending" and owns the timer: its setState belongs to this effect on purpose.
  const { payloadKey, armed, dirty } = view;
  useEffect(() => {
    if (!armed || !reportSectionId) return;
    return engine.armDebounce(payloadKey, reportSectionId, debounceMs);
  }, [engine, payloadKey, armed, reportSectionId, debounceMs, queuedRetryRevision]);

  // A partially typed row is unsaved user content even though it cannot change
  // the payload yet, so leaving the page still warns about it.
  useBeforeUnloadGuard(recovery !== null || dirty || (args.localOnlyRows ?? 0) > 0);

  return {
    lastFailureKind,
    recovery,
    retrySameAttempt: engine.retrySameAttempt,
    isRecoveryBlocked: engine.isRecoveryBlocked,
    state: recoveryAutosaveState(recovery, view.state),
    lastSavedAt,
    dirty,
    currentPayloadMatchesSavedBaseline: view.currentPayloadMatchesSavedBaseline,
    isInFlight: saveDraft.isPending,
    forceSave: engine.forceSave,
    savePersisted: engine.savePersisted,
    abandonPersisted: engine.abandonPersisted,
    primeBaseline: engine.primeBaseline,
    adoptBaseline: engine.adoptBaseline,
  };
}
