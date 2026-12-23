import type { ReportSectionReadModel } from "@weeklyreport/shared";

import * as effects from "./autosave-effects";
import type { AutosaveMutationHandle } from "./autosave-mutation";
import { type PersistedIntentOwner, settleDropped } from "./autosave-persisted-intent";
import type { SaveRecoveryHandle } from "./autosave-recovery";
import { currentSaveRequest, draftSaveRequest as saveRequest } from "./autosave-request";
import type {
  AutosaveRequest,
  AutosaveSinks,
  PersistedSaveResult,
  UseLeadFormAutosaveArgs,
} from "./autosave-types";
import { baselineOperations } from "./save-engine/baseline-operations";
import type { AutosaveEngine } from "./save-engine/engine-contract";
import { initialAutosaveValues } from "./save-engine/initial-values";
import { type FailedSave, reportCurrentFailure } from "./save-engine/save-failure";
import { registerDispatch } from "./save-engine/save-queue";
import {
  adoptSavedRevision,
  type CompletedSave,
  isSupersededSuccess,
  releaseOwnedRecovery,
} from "./save-engine/save-success";
import type { SaveTimer } from "./save-engine/save-timer";

interface AutosaveLiveState {
  persisted: PersistedIntentOwner;
  recovery: SaveRecoveryHandle;
  inFlight: Set<AutosaveRequest>;
  generation: symbol;
  version: number;
  lastSaved: string | null;
  timer: SaveTimer;
  args: UseLeadFormAutosaveArgs;
  mutation: AutosaveMutationHandle;
  readonly renewGeneration: (label: string) => void;
  readonly bind: (args: UseLeadFormAutosaveArgs, mutation: AutosaveMutationHandle) => void;
  readonly disable: () => void;
  readonly confirmVersion: (version: number) => void;
  readonly recordSaved: (savedKey: string | null) => void;
}

function drainCurrentSave(
  live: AutosaveLiveState,
  sinks: AutosaveSinks,
  queued: AutosaveRequest,
): void {
  if (!live.args.enabled) {
    settleDropped(queued, "obsolete");
    return;
  }
  if (!queued.persistedAttempt && (live.persisted.blocked() || queued.key === live.lastSaved))
    return;
  sinks.setState("saving");
  const version = Math.max(live.version, queued.version);
  const request = registerDispatch(live, { ...queued, version });
  live.mutation.mutate(request);
}

// Drain to the section the queue was built for — the hook survives navigation.
function drainQueuedSave(live: AutosaveLiveState, sinks: AutosaveSinks): void {
  if (live.recovery.blocked() || live.inFlight.size > 0) return;
  const queued = live.persisted.takeQueued();
  if (queued === null) return;
  if (queued.generation !== live.generation) {
    const request = registerDispatch(live, queued);
    live.mutation.mutate(request);
    return;
  }
  drainCurrentSave(live, sinks, queued);
}

function saveSucceeded(
  live: AutosaveLiveState,
  sinks: AutosaveSinks,
  completion: CompletedSave,
): void {
  const { saved, request } = completion;
  live.inFlight.delete(request);
  if (!live.persisted.canComplete(request)) {
    drainQueuedSave(live, sinks);
    return;
  }
  const { generation, version, recovery } = live;
  const { reportSectionId } = live.args;
  if (isSupersededSuccess(completion, { generation, reportSectionId, version, recovery })) {
    settleDropped(request, "obsolete");
    live.persisted.reconcileObsolete(request, saved, live.generation);
    drainQueuedSave(live, sinks);
    return;
  }
  if (!releaseOwnedRecovery(live, sinks, completion)) return;
  const { persisted, args, confirmVersion, recordSaved } = live;
  adoptSavedRevision(completion, { persisted, args, sinks, confirmVersion, recordSaved });
  drainQueuedSave(live, sinks);
}

function failCurrentSave(live: AutosaveLiveState, sinks: AutosaveSinks, failure: FailedSave): void {
  // A confirmed newer revision fences this request's CAS, even if its
  // transport reports failure later. Keep that baseline and pending edits.
  const uncertain = effects.saveFailureKind(failure.err) === "uncertain";
  const fenced = failure.request.version < live.version && live.lastSaved !== null;
  if (uncertain && fenced) {
    effects.reportObsoleteSaveFailure(sinks);
    drainQueuedSave(live, sinks);
    return;
  }
  const { persisted, args, lastSaved, recordSaved } = live;
  reportCurrentFailure(failure, { persisted, args, sinks, uncertain, lastSaved, recordSaved });
}

function saveFailed(live: AutosaveLiveState, sinks: AutosaveSinks, failure: FailedSave): void {
  const { err, request } = failure;
  live.inFlight.delete(request);
  const { generation } = request;
  if (live.recovery.fail(request, err)) {
    effects.reportOwnedFailure(live.args, sinks, err);
    return;
  }
  if (!live.persisted.canComplete(request)) {
    drainQueuedSave(live, sinks);
    return;
  }
  effects.settleFailedAttempt(request, generation === live.generation);
  if (generation !== live.generation) {
    live.persisted.dropGeneration(generation);
    drainQueuedSave(live, sinks);
    return;
  }
  failCurrentSave(live, sinks, failure);
}

function issueSave(
  live: AutosaveLiveState,
  sinks: AutosaveSinks,
  request: AutosaveRequest,
): Promise<unknown> {
  if (live.inFlight.size > 0 || live.recovery.blocked() || live.mutation.isPending) {
    live.persisted.replaceQueued(request);
    return Promise.resolve();
  }
  sinks.setState("saving");
  const dispatched = registerDispatch(live, request);
  return live.mutation.mutateAsync(dispatched);
}

// When a save is already in flight the payload is stashed for the success
// drain instead of starting a second parallel mutation on the single
// in-flight slot (mirrors forceSave's guard); otherwise the save starts with
// the live version injected.
function fireDebouncedSave(
  live: AutosaveLiveState,
  sinks: AutosaveSinks,
  { payloadKey, reportSectionId }: { payloadKey: string; reportSectionId: string },
): void {
  const current = live.args.payload;
  if (current === null || !live.args.enabled || live.persisted.blocked()) return;
  void issueSave(live, sinks, saveRequest(live, payloadKey, { ...current, reportSectionId })).catch(
    () => undefined,
  );
}

async function forceSaveNow(live: AutosaveLiveState, sinks: AutosaveSinks): Promise<void> {
  const request = currentSaveRequest(live.args, live);
  if (!request || live.persisted.blocked() || request.key === live.lastSaved) return;
  live.timer.cancel();
  await issueSave(live, sinks, request).catch(() => undefined);
}

function savePersistedNow(
  live: AutosaveLiveState,
  sinks: AutosaveSinks,
  token: string,
): Promise<PersistedSaveResult> {
  live.timer.cancel();
  if (live.recovery.blocked()) return Promise.resolve({ status: "failed", token });
  const current = currentSaveRequest(live.args, live);
  if (!current) return Promise.resolve({ status: "obsolete", token });
  const { request, promise } = live.persisted.create(current, token);
  void issueSave(live, sinks, request).catch(() => undefined);
  return promise;
}

function retrySameAttempt(live: AutosaveLiveState, token: string): boolean {
  const request = live.args.enabled ? live.recovery.retry(token) : null;
  if (request) live.mutation.mutate(request);
  return request !== null;
}

function lifecycleOperations(live: AutosaveLiveState, sinks: AutosaveSinks) {
  return {
    // Re-sync every live value from the latest committed args.
    stamp: (next: UseLeadFormAutosaveArgs, mutation: AutosaveMutationHandle) => {
      if (live.args.reportSectionId !== next.reportSectionId) {
        sinks.setFailureKind?.(undefined);
        live.recovery.clear();
        live.persisted.invalidate();
        live.timer.cancel();
        live.renewGeneration("autosave-generation");
      }
      live.bind(next, mutation);
    },
    dispose: () => {
      live.recovery.clear();
      live.persisted.invalidate();
      live.timer.cancel();
      live.renewGeneration("unmounted-autosave");
      live.disable();
      live.persisted.takeQueued();
    },
  };
}

function saveOperations(live: AutosaveLiveState, sinks: AutosaveSinks) {
  return {
    onSaveSuccess: (saved: ReportSectionReadModel, request: AutosaveRequest) => {
      saveSucceeded(live, sinks, { saved, request });
    },
    onSaveError: (err: unknown, request: AutosaveRequest) => {
      saveFailed(live, sinks, { err, request });
    },
    // Announces the pending save and arms the debounce; returns its cleanup.
    armDebounce: (payloadKey: string, reportSectionId: string, debounceMs: number) => {
      sinks.setState("pending");
      return live.timer.arm(() => {
        fireDebouncedSave(live, sinks, { payloadKey, reportSectionId });
      }, debounceMs);
    },
    // Cancels the pending debounce timer and saves now; an in-flight save
    // makes it queue the current payload for the success drain instead.
    forceSave: () => forceSaveNow(live, sinks),
    savePersisted: (token: string) => savePersistedNow(live, sinks, token),
  };
}

function engineBaselineOperations(live: AutosaveLiveState, sinks: AutosaveSinks) {
  const { recovery, persisted, timer, recordSaved } = live;
  const dropQueuedForActivation = () => {
    persisted.dropGeneration(live.generation);
  };
  const owners = { recovery, persisted, timer, recordSaved, dropQueuedForActivation };
  return baselineOperations(owners, sinks);
}

// The autosave engine: one unit that owns the live holder and exposes only
// intent operations. Every operation is a stable identity.
export function createAutosaveEngine(
  args: UseLeadFormAutosaveArgs,
  sinks: AutosaveSinks,
): AutosaveEngine {
  const live = createInitialAutosaveState(args, sinks);
  return {
    ...lifecycleOperations(live, sinks),
    ...saveOperations(live, sinks),
    ...engineBaselineOperations(live, sinks),
    isRecoveryBlocked: live.recovery.blocked,
    retrySameAttempt: (token: string) => retrySameAttempt(live, token),
  };
}

// The only writers of the holder's mutable values.
function createInitialAutosaveState(
  args: UseLeadFormAutosaveArgs,
  sinks: AutosaveSinks,
): AutosaveLiveState {
  const live: AutosaveLiveState = {
    ...initialAutosaveValues(args, sinks),
    renewGeneration: (label) => {
      live.generation = Symbol(label);
    },
    bind: (next, mutation) => {
      live.args = next;
      live.mutation = mutation;
      // Re-sync the live version from the prop (e.g. a reseed after fillFrom or
      // a conflict refetch). A successful save advances it ahead of this in the
      // same tick; the prop catches up on the next render.
      live.version = next.version;
    },
    disable: () => {
      live.args = { ...live.args, enabled: false };
    },
    confirmVersion: (version) => {
      live.version = version;
    },
    recordSaved: (savedKey) => {
      live.lastSaved = savedKey;
    },
  };
  return live;
}
