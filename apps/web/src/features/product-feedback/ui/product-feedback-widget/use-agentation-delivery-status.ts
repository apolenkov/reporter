import type { Annotation } from "agentation";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  confirmDelivery,
  type DeliveryCandidate,
  type ScopeReference,
  type SetCandidate,
} from "./agentation-delivery-probe";
import { type SessionReference, useAnnotationHandlers } from "./use-annotation-handlers";

interface UseAgentationDeliveryStatusResult {
  canRetry: boolean;
  onAnnotationAdd: (annotation: Annotation) => void;
  onAnnotationDelete: (annotation: Annotation) => void;
  onAnnotationsClear: (annotations: Annotation[]) => void;
  onSessionCreated: (sessionId: string, mountRevision: number) => void;
  retry: () => void;
  retryRevision: number;
  retrySessionId: string | null;
  retrying: boolean;
  status: "idle" | "checking" | "retrying" | "unconfirmed";
  unconfirmed: boolean;
}

export {
  AGENTATION_CONFIRMATION_DELAYS_MS,
  AGENTATION_CONFIRMATION_TIMEOUT_MS,
} from "../agentation-delivery-confirmation";

interface UseAgentationDeliveryStatusOptions {
  readonly authorUserId: string | null;
  readonly initialSessionId: string | null;
  readonly scopeKey: string;
}

function useCandidateConfirmation(
  candidate: DeliveryCandidate | null,
  scope: ScopeReference,
  setCandidate: SetCandidate,
) {
  useEffect(() => {
    if (
      (candidate?.state !== "checking" && candidate?.state !== "retrying") ||
      candidate.scope !== scope
    )
      return;

    const controller = new AbortController();
    void confirmDelivery(candidate, controller.signal, setCandidate);

    return () => {
      controller.abort();
    };
  }, [candidate, scope, setCandidate]);
}

function useDeliveryRetry(
  candidate: DeliveryCandidate | null,
  scope: ScopeReference,
  setCandidate: SetCandidate,
) {
  const [retryRevision, setRetryRevision] = useState(0);
  const retryRevisionRef = useRef(0);
  const [retrySession, setRetrySession] = useState<SessionReference | null>(null);

  const retry = useCallback(() => {
    if (candidate?.scope !== scope || !candidate.sessionId) return;

    setRetrySession({ id: candidate.sessionId, scope });
    setCandidate({
      ...candidate,
      state: "retrying",
    });
    retryRevisionRef.current += 1;
    setRetryRevision(retryRevisionRef.current);
  }, [candidate, scope, setCandidate]);

  const retrySessionId = retrySession?.scope === scope ? retrySession.id : null;
  return { retry, retryRevision, retryRevisionRef, retrySessionId };
}

function withSession(
  current: DeliveryCandidate | null,
  sessionId: string,
  scope: ScopeReference,
): DeliveryCandidate | null {
  if (current?.scope !== scope || current.sessionId === sessionId) return current;
  return {
    ...current,
    sessionId,
    state: current.state === "checking" ? "checking" : "retrying",
  };
}

interface DeliveryEventOptions {
  readonly scope: ScopeReference;
  readonly initialSessionId: string | null;
  readonly retryRevisionRef: RefObject<number>;
  readonly setCandidate: SetCandidate;
}

function useDeliveryEvents({
  scope,
  initialSessionId,
  retryRevisionRef,
  setCandidate,
}: DeliveryEventOptions) {
  const activeScopeRef = useRef(scope);
  const sessionRef = useRef<SessionReference | null>(
    initialSessionId ? { id: initialSessionId, scope } : null,
  );

  useEffect(() => {
    activeScopeRef.current = scope;
    sessionRef.current = initialSessionId ? { id: initialSessionId, scope } : null;
  }, [initialSessionId, scope]);

  const onSessionCreated = useCallback(
    (sessionId: string, mountRevision: number) => {
      if (activeScopeRef.current !== scope || mountRevision !== retryRevisionRef.current) return;
      sessionRef.current = { id: sessionId, scope };
      setCandidate((current) => withSession(current, sessionId, scope));
    },
    [scope, retryRevisionRef, setCandidate],
  );

  const handlers = useAnnotationHandlers({ scope, activeScopeRef, setCandidate }, sessionRef);
  return { onSessionCreated, ...handlers };
}

function describeCandidate(candidate: DeliveryCandidate | null, scope: ScopeReference) {
  const current = candidate?.scope === scope ? candidate : null;
  return {
    canRetry: current?.state === "unconfirmed" && Boolean(current.sessionId),
    retrying: current?.state === "retrying",
    status: current?.state ?? ("idle" as const),
    unconfirmed: current?.state === "unconfirmed" || current?.state === "retrying",
  };
}

export function useAgentationDeliveryStatus({
  authorUserId,
  initialSessionId,
  scopeKey,
}: UseAgentationDeliveryStatusOptions): UseAgentationDeliveryStatusResult {
  const scope = useMemo(
    () => ({ authorUserId, initialSessionId, key: scopeKey }),
    [authorUserId, initialSessionId, scopeKey],
  );
  const [candidate, setCandidate] = useState<DeliveryCandidate | null>(null);
  const { retry, retryRevision, retryRevisionRef, retrySessionId } = useDeliveryRetry(
    candidate,
    scope,
    setCandidate,
  );
  const events = useDeliveryEvents({ scope, initialSessionId, retryRevisionRef, setCandidate });

  useCandidateConfirmation(candidate, scope, setCandidate);

  return {
    ...events,
    ...describeCandidate(candidate, scope),
    retry,
    retryRevision,
    retrySessionId,
  };
}
