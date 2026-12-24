import type { Annotation } from "agentation";
import type { Dispatch, SetStateAction } from "react";

import {
  abortableDelay,
  AGENTATION_CONFIRMATION_DELAYS_MS,
  sessionContainsClientIdWithinTimeout,
} from "../agentation-delivery-confirmation";

export interface ScopeReference {
  readonly authorUserId: string | null;
  readonly initialSessionId: string | null;
  readonly key: string;
}

export interface DeliveryCandidate {
  readonly annotation: Annotation;
  readonly clientId: string;
  readonly scope: ScopeReference;
  readonly sessionId?: string;
  readonly state: "checking" | "retrying" | "unconfirmed";
}

export type SetCandidate = Dispatch<SetStateAction<DeliveryCandidate | null>>;

type ProbeOutcome = "confirmed" | "missing" | "aborted";

async function isDelivered(
  { sessionId, clientId, scope }: DeliveryCandidate,
  signal: AbortSignal,
): Promise<boolean> {
  const { authorUserId } = scope;
  if (!sessionId || !authorUserId) return false;
  return sessionContainsClientIdWithinTimeout({ sessionId, clientId, authorUserId }, signal);
}

async function probeDelivery(
  candidate: DeliveryCandidate,
  delay: number,
  signal: AbortSignal,
): Promise<ProbeOutcome> {
  try {
    await abortableDelay(delay, signal);
    signal.throwIfAborted();
    return (await isDelivered(candidate, signal)) ? "confirmed" : "missing";
  } catch {
    return signal.aborted ? "aborted" : "missing";
  }
}

export async function confirmDelivery(
  expectedCandidate: DeliveryCandidate,
  signal: AbortSignal,
  setCandidate: SetCandidate,
): Promise<void> {
  for (const delay of AGENTATION_CONFIRMATION_DELAYS_MS) {
    const outcome = await probeDelivery(expectedCandidate, delay, signal);
    if (outcome === "aborted") return;
    if (outcome === "confirmed") {
      setCandidate((current) => (current === expectedCandidate ? null : current));
      return;
    }
  }

  setCandidate((current) =>
    current === expectedCandidate ? { ...current, state: "unconfirmed" } : current,
  );
}
