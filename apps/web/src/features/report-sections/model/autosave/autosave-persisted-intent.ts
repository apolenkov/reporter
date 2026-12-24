import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { sectionToDraftPayload } from "../lead-form-2/lead-section-draft-payload";
import type {
  AutosaveRequest,
  DraftSaveContent,
  PersistedSaveAttempt,
  PersistedSaveResult,
  UseLeadFormAutosaveArgs,
} from "./autosave-types";
import { encodeDraftSaveComparisonKey } from "./conflict-retained-edits/draft-save-comparison-key";
import {
  rebaseQueuedRequest,
  reconcileQueuedRequest,
  reconcileSavedPayloadIdentities,
} from "./lead-form-draft-reconcile/lead-form-draft-reconcile";

interface PersistedIntentRequest extends AutosaveRequest {
  readonly persistedAttempt: PersistedSaveAttempt;
}

export interface PersistedIntentOwner {
  readonly queued: () => AutosaveRequest | null;
  readonly queuedFor: (generation: symbol) => AutosaveRequest | null;
  readonly replaceQueued: (next: AutosaveRequest | null) => void;
  readonly takeQueued: () => AutosaveRequest | null;
  readonly dropGeneration: (generation: symbol) => void;
  readonly rebaseQueued: (
    request: AutosaveRequest,
    payload: DraftSaveContent | null,
    version: number,
  ) => void;
  readonly reconcileObsolete: (
    request: AutosaveRequest,
    saved: ReportSectionReadModel,
    generation: symbol,
  ) => void;
  readonly blocked: () => boolean;
  readonly canComplete: (request: AutosaveRequest) => boolean;
  readonly create: (
    request: AutosaveRequest,
    token: string,
  ) => {
    readonly request: PersistedIntentRequest;
    readonly promise: Promise<PersistedSaveResult>;
  };
  readonly accept: (request: AutosaveRequest, saved: ReportSectionReadModel) => boolean | null;
  readonly abandon: (token: string) => boolean;
  readonly adopt: () => void;
  readonly invalidate: () => void;
}

export function reconcileCurrentSave(
  owner: PersistedIntentOwner,
  onSaved: UseLeadFormAutosaveArgs["onSaved"],
  { saved, request }: { saved: ReportSectionReadModel; request: AutosaveRequest },
): string {
  const queued = owner.queuedFor(request.generation);
  const reconciliation = onSaved?.(saved, request.payload, {
    queuedPayload: queued?.payload ?? null,
    attempt: { token: request.persistedAttempt?.token, expectedVersion: request.version },
  });
  if (reconciliation && queued)
    owner.rebaseQueued(queued, reconciliation.queuedPayload, saved.version);
  return reconciliation?.savedKey ?? request.key;
}

export function settleDropped(
  request: AutosaveRequest | null,
  status: "superseded" | "obsolete",
): void {
  request?.persistedAttempt?.settle({
    status,
    token: request.persistedAttempt.token,
  });
}

export function persistedResponseMatches(
  request: AutosaveRequest,
  saved: ReportSectionReadModel,
): boolean | null {
  const savedPayload = sectionToDraftPayload(saved);
  const expected = reconcileSavedPayloadIdentities(request.payload, savedPayload, request.payload);
  return (
    saved.reportSectionId === request.payload.reportSectionId &&
    saved.version > request.version &&
    encodeDraftSaveComparisonKey(expected) === encodeDraftSaveComparisonKey(savedPayload)
  );
}

function settlePersistedSuccess(
  request: AutosaveRequest,
  saved: ReportSectionReadModel,
): boolean | null {
  const attempt = request.persistedAttempt;
  if (!attempt) return null;
  const accepted = persistedResponseMatches(request, saved);
  attempt.settle(
    accepted
      ? {
          status: "accepted",
          token: attempt.token,
          payload: sectionToDraftPayload(saved),
          reportSectionId: saved.reportSectionId,
          version: saved.version,
        }
      : { status: "failed", token: attempt.token },
  );
  return accepted;
}

function settleAll(active: Set<PersistedSaveAttempt>, status: "obsolete" | "superseded"): void {
  for (const attempt of active) attempt.settle({ status, token: attempt.token });
}

interface AttemptRegistry {
  readonly active: Set<PersistedSaveAttempt>;
  readonly barrier: { token: string | null };
}

function createQueueOperations() {
  const queued: { request: AutosaveRequest | null } = { request: null };
  const replaceQueued = (next: AutosaveRequest | null) => {
    if (queued.request?.persistedAttempt !== next?.persistedAttempt)
      settleDropped(queued.request, "superseded");
    queued.request = next;
  };
  return {
    queued: () => queued.request,
    queuedFor: (generation: symbol) =>
      queued.request?.generation === generation ? queued.request : null,
    replaceQueued,
    takeQueued: () => {
      const request = queued.request;
      queued.request = null;
      return request;
    },
    dropGeneration: (generation: symbol) => {
      if (queued.request?.generation === generation) replaceQueued(null);
    },
  };
}

function reconciliationOperations(queue: ReturnType<typeof createQueueOperations>) {
  return {
    rebaseQueued: (request: AutosaveRequest, payload: DraftSaveContent | null, version: number) => {
      queue.replaceQueued(rebaseQueuedRequest(request, payload, version));
    },
    reconcileObsolete: (
      request: AutosaveRequest,
      saved: ReportSectionReadModel,
      generation: symbol,
    ) => {
      if (request.generation === generation) return;
      const submitted = { generation: request.generation, payload: request.payload };
      const reconciled = reconcileQueuedRequest(queue.queued(), saved, submitted);
      if (reconciled) queue.replaceQueued(reconciled);
    },
  };
}

function createAttempt(active: AttemptRegistry["active"], request: AutosaveRequest, token: string) {
  const deferred = Promise.withResolvers<PersistedSaveResult>();
  const attempt: PersistedSaveAttempt = {
    token,
    settle: (result) => {
      if (active.delete(attempt)) deferred.resolve(result);
    },
  };
  active.add(attempt);
  return {
    request: { ...request, persistedAttempt: attempt },
    promise: deferred.promise,
  };
}

function attemptOperations({ active, barrier }: AttemptRegistry) {
  return {
    blocked: () => barrier.token !== null,
    canComplete: (request: AutosaveRequest) =>
      !request.persistedAttempt || active.has(request.persistedAttempt),
    adopt: () => {
      settleAll(active, "superseded");
    },
  };
}

// Only this engine activation's explicit persisted attempts, never transport or
// render state. Callers receive operations rather than the mutable registry.
export function createPersistedIntentOwner(): PersistedIntentOwner {
  const active = new Set<PersistedSaveAttempt>();
  const queue = createQueueOperations();
  const barrier: AttemptRegistry["barrier"] = { token: null };
  return {
    ...queue,
    ...reconciliationOperations(queue),
    ...attemptOperations({ active, barrier }),
    create: (request: AutosaveRequest, token: string) => {
      barrier.token = token;
      return createAttempt(active, request, token);
    },
    accept: (request: AutosaveRequest, saved: ReportSectionReadModel) => {
      const accepted = settlePersistedSuccess(request, saved);
      const token = request.persistedAttempt?.token;
      if (accepted && token && barrier.token?.localeCompare(token) === 0) barrier.token = null;
      return accepted;
    },
    abandon: (token: string) => {
      if (barrier.token !== token) return false;
      barrier.token = null;
      return true;
    },
    invalidate: () => {
      settleAll(active, "obsolete");
      barrier.token = null;
      if (queue.queued()?.persistedAttempt) queue.replaceQueued(null);
    },
  };
}
