import { LeadFormWriteError } from "../lead-form/lead-form-write-port/lead-form-write-port";
import type { AutosaveRecovery, AutosaveRequest } from "./autosave-types";

function freezePayload(value: unknown): void {
  if (value === null || typeof value !== "object") return;
  for (const child of Object.values(value)) freezePayload(child);
  Object.freeze(value);
}

export function captureAutosaveRequest(request: AutosaveRequest): AutosaveRequest {
  const payload = structuredClone(request.payload);
  freezePayload(payload);
  return Object.freeze({ ...request, payload });
}

interface RecoveryState {
  original: AutosaveRequest | null;
  phase: AutosaveRecovery["phase"];
  pending: number;
  dispatched: number;
  conflicts: number;
}

// Only when every dispatched copy answered a stale-version conflict is it
// proven that nothing of the original was applied and nothing is in flight.
function provenUnapplied(state: RecoveryState, token: string): boolean {
  return (
    state.original?.persistedAttempt?.token === token &&
    state.pending === 0 &&
    state.conflicts === state.dispatched
  );
}

function idleRecoveryState(): RecoveryState {
  return {
    original: null,
    phase: "pending",
    pending: 0,
    dispatched: 0,
    conflicts: 0,
  };
}

export interface SaveRecoveryHandle {
  readonly blocked: () => boolean;
  readonly owns: (request: AutosaveRequest) => boolean;
  readonly start: (request: AutosaveRequest) => void;
  readonly retry: (token: string) => AutosaveRequest | null;
  readonly fail: (request: AutosaveRequest, error: unknown) => boolean;
  readonly mismatch: (request: AutosaveRequest) => void;
  readonly clear: () => void;
  readonly admitsAbandon: (token: string) => boolean;
}

type PublishRecovery = (state: AutosaveRecovery | null) => void;

interface RecoveryStore {
  readonly read: () => Readonly<RecoveryState>;
  readonly write: (change: Partial<RecoveryState>) => void;
  readonly notify: () => void;
  readonly publish: PublishRecovery;
}

// The mutable recovery state stays here; operations read it and name changes.
function createRecoveryStore(publish: PublishRecovery): RecoveryStore {
  const state = idleRecoveryState();
  return {
    read: (): Readonly<RecoveryState> => state,
    write: (change: Partial<RecoveryState>) => {
      Object.assign(state, change);
    },
    notify: () => {
      const { original, phase, pending } = state;
      if (!original?.persistedAttempt) return;
      publish({
        token: original.persistedAttempt.token,
        reportSectionId: original.payload.reportSectionId,
        expectedVersion: original.version,
        phase,
        pendingTransports: pending,
        ...(provenUnapplied(state, original.persistedAttempt.token)
          ? { versionConflict: true }
          : {}),
      });
    },
    publish,
  };
}

function ownsRequest(store: RecoveryStore, request: AutosaveRequest): boolean {
  const { original } = store.read();
  return original !== null && request.persistedAttempt === original.persistedAttempt;
}

function startRecovery(store: RecoveryStore, request: AutosaveRequest): void {
  if (!request.persistedAttempt) return;
  store.write({
    original: captureAutosaveRequest(request),
    phase: "pending",
    pending: 1,
    dispatched: 1,
    conflicts: 0,
  });
  store.notify();
}

function retryRecovery(store: RecoveryStore, token: string): AutosaveRequest | null {
  const { original, phase, pending, dispatched } = store.read();
  if (!original || original.persistedAttempt?.token !== token) return null;
  if (phase === "reconciliation" || pending > 1) return null;
  store.write({ pending: pending + 1, dispatched: dispatched + 1 });
  store.notify();
  return original;
}

function phaseAfterFailure(
  phase: AutosaveRecovery["phase"],
  error: unknown,
): AutosaveRecovery["phase"] {
  if (error instanceof LeadFormWriteError && error.kind !== "ambiguous") return "reconciliation";
  return phase === "reconciliation" ? phase : "ambiguous";
}

function failRecovery(store: RecoveryStore, request: AutosaveRequest, error: unknown): boolean {
  if (!ownsRequest(store, request)) return false;
  const { pending, conflicts, phase } = store.read();
  // The legacy typed "error" has no reliable delivery semantics. Fail
  // closed until the adapter can distinguish an ambiguous transport result.
  const conflicted = error instanceof LeadFormWriteError && error.kind === "conflict";
  store.write({
    pending: Math.max(0, pending - 1),
    conflicts: conflicted ? conflicts + 1 : conflicts,
    phase: phaseAfterFailure(phase, error),
  });
  store.notify();
  return true;
}

function mismatchRecovery(store: RecoveryStore, request: AutosaveRequest): void {
  if (!ownsRequest(store, request)) return;
  store.write({ pending: Math.max(0, store.read().pending - 1), phase: "reconciliation" });
  store.notify();
}

// The Lead dismissing a proven-unapplied original releases the barrier.
function admitAbandon(store: RecoveryStore, token: string): boolean {
  if (store.read().original === null) return true;
  if (!provenUnapplied(store.read(), token)) return false;
  store.write({ original: null });
  store.publish(null);
  return true;
}

// One explicit whole-section operation owns all exact-version competitors.
// An error is evidence, not settlement: a different response may still succeed.
export function createSaveRecovery(publish: PublishRecovery): SaveRecoveryHandle {
  const store = createRecoveryStore(publish);
  return {
    blocked: () => store.read().original !== null,
    owns: (request: AutosaveRequest) => ownsRequest(store, request),
    start: (request: AutosaveRequest) => {
      startRecovery(store, request);
    },
    retry: (token: string) => retryRecovery(store, token),
    fail: (request: AutosaveRequest, error: unknown) => failRecovery(store, request, error),
    mismatch: (request: AutosaveRequest) => {
      mismatchRecovery(store, request);
    },
    clear: () => {
      store.write({ original: null, pending: 0 });
      store.publish(null);
    },
    admitsAbandon: (token: string) => admitAbandon(store, token),
  };
}
