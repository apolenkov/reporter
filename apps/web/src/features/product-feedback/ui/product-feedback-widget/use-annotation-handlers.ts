import type { Annotation } from "agentation";
import { type RefObject, useCallback } from "react";

import type { ScopeReference, SetCandidate } from "./agentation-delivery-probe";

export interface SessionReference {
  readonly id: string;
  readonly scope: ScopeReference;
}

function annotationMatchesClientId(annotation: Annotation, clientId: string) {
  return annotation.id === clientId;
}

interface AnnotationScope {
  readonly scope: ScopeReference;
  readonly activeScopeRef: RefObject<ScopeReference>;
  readonly setCandidate: SetCandidate;
}

function useAnnotationAdd(
  { scope, activeScopeRef, setCandidate }: AnnotationScope,
  sessionRef: RefObject<SessionReference | null>,
) {
  return useCallback(
    (annotation: Annotation) => {
      if (activeScopeRef.current !== scope) return;
      const knownSession = sessionRef.current;
      const sessionId =
        annotation.sessionId ??
        (knownSession?.scope === scope ? knownSession.id : (scope.initialSessionId ?? undefined));
      setCandidate({
        annotation,
        clientId: annotation.id,
        scope,
        ...(sessionId ? { sessionId } : {}),
        state: "checking",
      });
    },
    [scope, activeScopeRef, sessionRef, setCandidate],
  );
}

function useAnnotationDelete({ scope, activeScopeRef, setCandidate }: AnnotationScope) {
  return useCallback(
    (annotation: Annotation) => {
      if (activeScopeRef.current !== scope) return;
      setCandidate((current) =>
        current?.scope === scope && annotationMatchesClientId(annotation, current.clientId)
          ? null
          : current,
      );
    },
    [scope, activeScopeRef, setCandidate],
  );
}

function useAnnotationsClear({ scope, activeScopeRef, setCandidate }: AnnotationScope) {
  return useCallback(
    (annotations: Annotation[]) => {
      if (activeScopeRef.current !== scope) return;
      setCandidate((current) =>
        current?.scope === scope &&
        annotations.some((annotation) => annotationMatchesClientId(annotation, current.clientId))
          ? null
          : current,
      );
    },
    [scope, activeScopeRef, setCandidate],
  );
}

interface AnnotationHandlers {
  readonly onAnnotationAdd: (annotation: Annotation) => void;
  readonly onAnnotationDelete: (annotation: Annotation) => void;
  readonly onAnnotationsClear: (annotations: Annotation[]) => void;
}

export function useAnnotationHandlers(
  annotationScope: AnnotationScope,
  sessionRef: RefObject<SessionReference | null>,
): AnnotationHandlers {
  const onAnnotationAdd = useAnnotationAdd(annotationScope, sessionRef);
  const onAnnotationDelete = useAnnotationDelete(annotationScope);
  const onAnnotationsClear = useAnnotationsClear(annotationScope);
  return { onAnnotationAdd, onAnnotationDelete, onAnnotationsClear };
}
