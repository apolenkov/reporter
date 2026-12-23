"use client";

import {
  type DehydratedState,
  HydrationBoundary,
  type QueryClient,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, type JSX, type ReactNode, useContext, useEffect, useState } from "react";

const HydratedQueriesContext = createContext<ReadonlySet<string> | null>(null);

const AUTH_ME_QUERY_KEY = [["auth", "me"]] as const;
const NO_SESSION_KNOWN = "unknown";
const ANONYMOUS_SESSION = "anonymous";

const EMPTY_STATE: DehydratedState = { mutations: [], queries: [] };

// Every answer enters a browser cache once. "Back" shows the same answer again,
// and by then the cache may have been cleared for another person or role.
const takenStates = new WeakMap<QueryClient, WeakSet<DehydratedState>>();

function isTaken(client: QueryClient, state: DehydratedState): boolean {
  return takenStates.get(client)?.has(state) ?? false;
}

function markTaken(client: QueryClient, state: DehydratedState): void {
  const taken = takenStates.get(client) ?? new WeakSet<DehydratedState>();
  taken.add(state);
  takenStates.set(client, taken);
}

function hashesHydratedDuringRender(
  client: QueryClient,
  state: DehydratedState,
): ReadonlySet<string> {
  const cache = client.getQueryCache();
  return new Set(
    state.queries
      .filter((query) => cache.get(query.queryHash) === undefined)
      .map((query) => query.queryHash),
  );
}

// The cached auth.me answer is the current browser identity. Missing data means
// the page is hydrating for the first time; a failed refresh keeps the last answer.
function readAuthMeIdentity(client: QueryClient): string {
  const query = client.getQueryCache().find({ queryKey: AUTH_ME_QUERY_KEY, exact: false });
  const data: unknown = query?.state.data;
  if (data === undefined) return NO_SESSION_KNOWN;
  if (data === null) return ANONYMOUS_SESSION;
  if (typeof data === "object" && "userId" in data) {
    return typeof data.userId === "string" ? data.userId : NO_SESSION_KNOWN;
  }
  return NO_SESSION_KNOWN;
}

function ownerMatchesIdentity(ownerUserId: string | null, identity: string): boolean {
  if (identity === NO_SESSION_KNOWN) return true;
  if (ownerUserId === null) return identity === ANONYMOUS_SESSION;
  return identity === ownerUserId;
}

interface Hydration {
  readonly client: QueryClient;
  readonly source: DehydratedState;
  readonly state: DehydratedState;
  readonly hydrated: ReadonlySet<string>;
}

function decideHydration(
  client: QueryClient,
  source: DehydratedState,
  ownerUserId: string | null,
): Hydration {
  const allowed =
    !isTaken(client, source) && ownerMatchesIdentity(ownerUserId, readAuthMeIdentity(client));
  const state = allowed ? source : EMPTY_STATE;
  return { client, source, state, hydrated: hashesHydratedDuringRender(client, state) };
}

export function useWasQueryHydratedThisNavigation(
  client: QueryClient,
  queryKey: readonly unknown[],
): boolean {
  const hydrated = useContext(HydratedQueriesContext);
  if (!hydrated || hydrated.size === 0) return false;
  const query = client.getQueryCache().find({ queryKey, exact: true });
  return query !== undefined && hydrated.has(query.queryHash);
}

export function ServerQueryHydrationBoundary({
  state,
  ownerUserId,
  children,
}: {
  readonly state: DehydratedState;
  /** The user whose data is in `state`, from the same server auth.me answer. */
  readonly ownerUserId: string | null;
  readonly children: ReactNode;
}): JSX.Element {
  const client = useQueryClient();
  // Decided once per answer: a later change of person or role clears the cache,
  // and this answer must not fill it again. Existing cached queries are hydrated
  // after commit by HydrationBoundary; only absent ones are ready in this render.
  const [decided, setDecided] = useState(() => decideHydration(client, state, ownerUserId));
  const stale = decided.client !== client || decided.source !== state;
  const current = stale ? decideHydration(client, state, ownerUserId) : decided;
  if (stale) setDecided(current);
  useEffect(() => {
    markTaken(client, state);
  }, [client, state]);
  return (
    <HydratedQueriesContext.Provider value={current.hydrated}>
      <HydrationBoundary state={current.state}>{children}</HydrationBoundary>
    </HydratedQueriesContext.Provider>
  );
}
