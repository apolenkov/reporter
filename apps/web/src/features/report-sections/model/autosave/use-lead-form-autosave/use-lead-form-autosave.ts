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

function useAutosaveEngine(resolvedArgs: UseLeadFormAutosaveArgs) {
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
      rearmRetry: () => {
        setQueuedRetryRevision((revision) => revision + 1);
      },
    }),
  );
  const state = { recovery, autosaveState, lastFailureKind, lastSavedAt, lastSavedKey };
  return { engine, queuedRetryRevision, ...state };
}

type AutosaveEngine = ReturnType<typeof createAutosaveEngine>;

function useEngineTransport(resolvedArgs: UseLeadFormAutosaveArgs, engine: AutosaveEngine) {
  const saveDraft = useSaveDraftMutation({
    writePort: resolvedArgs.writePort,
    onSuccess: engine.onSaveSuccess,
    onError: engine.onSaveError,
  });
  const { initialSavedKey = null } = resolvedArgs;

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
  return saveDraft;
}

function engineOperations(engine: AutosaveEngine) {
  return {
    retrySameAttempt: engine.retrySameAttempt,
    isRecoveryBlocked: engine.isRecoveryBlocked,
    forceSave: engine.forceSave,
    savePersisted: engine.savePersisted,
    abandonPersisted: engine.abandonPersisted,
    primeBaseline: engine.primeBaseline,
    adoptBaseline: engine.adoptBaseline,
  };
}

interface DebounceSchedule {
  readonly armed: boolean;
  readonly payloadKey: string;
  readonly reportSectionId: string | null;
  readonly debounceMs: number;
  readonly queuedRetryRevision: number;
}

// Every effect dep must be a primitive or a stable identity — never the args
// object — or an unrelated re-render restarts the timer and stretches the
// debounce window indefinitely.
// armDebounce announces "pending" and owns the timer: its setState belongs to this effect on purpose.
function useArmedDebounce(engine: AutosaveEngine, schedule: DebounceSchedule): void {
  const { armed, payloadKey, reportSectionId, debounceMs, queuedRetryRevision } = schedule;
  useEffect(() => {
    if (!armed || !reportSectionId) return;
    return engine.armDebounce(payloadKey, reportSectionId, debounceMs);
  }, [engine, payloadKey, armed, reportSectionId, debounceMs, queuedRetryRevision]);
}

function draftViewOf(
  args: UseLeadFormAutosaveArgs,
  live: ReturnType<typeof useAutosaveEngine>,
): ReturnType<typeof autosaveDraftView> {
  return autosaveDraftView({
    payload: args.payload,
    heldKey: args.heldKey ?? null,
    lastSavedKey: live.lastSavedKey,
    enabled: args.enabled,
    reportSectionId: args.reportSectionId,
    autosaveState: live.autosaveState,
    uncertain: live.lastFailureKind === "uncertain",
  });
}

function useLocalizedArgs(args: UseLeadFormAutosaveArgs): UseLeadFormAutosaveArgs {
  const locale = useAppLocale();
  return args.locale === undefined ? { ...args, locale } : args;
}

function renderedSnapshot(
  live: ReturnType<typeof useAutosaveEngine>,
  view: ReturnType<typeof autosaveDraftView>,
): Pick<
  AutosaveController,
  | "lastFailureKind"
  | "recovery"
  | "state"
  | "lastSavedAt"
  | "dirty"
  | "currentPayloadMatchesSavedBaseline"
> {
  return {
    lastFailureKind: live.lastFailureKind,
    recovery: live.recovery,
    state: recoveryAutosaveState(live.recovery, view.state),
    lastSavedAt: live.lastSavedAt,
    dirty: view.dirty,
    currentPayloadMatchesSavedBaseline: view.currentPayloadMatchesSavedBaseline,
  };
}

// Thin React wiring: render-visible state lives here, every mutable
// live value and save rule lives behind the engine's operations.
export function useLeadFormAutosave(args: UseLeadFormAutosaveArgs): AutosaveController & {
  retrySameAttempt: (token: string) => boolean;
  isRecoveryBlocked: () => boolean;
} {
  const resolvedArgs = useLocalizedArgs(args);
  const live = useAutosaveEngine(resolvedArgs);
  const { engine, recovery, queuedRetryRevision } = live;
  const saveDraft = useEngineTransport(resolvedArgs, engine);
  const view = draftViewOf(args, live);
  const { payloadKey, armed, dirty } = view;
  useArmedDebounce(engine, {
    armed,
    payloadKey,
    reportSectionId: args.reportSectionId,
    debounceMs: args.debounceMs ?? DEFAULT_DEBOUNCE_MS,
    queuedRetryRevision,
  });

  // A partially typed row is unsaved user content even though it cannot change
  // the payload yet, so leaving the page still warns about it.
  useBeforeUnloadGuard(recovery !== null || dirty || (args.localOnlyRows ?? 0) > 0);

  return {
    ...renderedSnapshot(live, view),
    ...engineOperations(engine),
    isInFlight: saveDraft.isPending,
  };
}
