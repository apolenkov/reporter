"use client";

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { AUTHORING_ROLES, type UserSession } from "@weeklyreport/shared";
import { useEffect, useMemo, useState } from "react";

import type { TRPCProxy } from "../trpc/trpc";
import { useTRPC } from "../trpc/trpc-context";
import {
  clearAccountCache,
  clearPrivateDraftCache,
  hasPrivateDraftQueries,
} from "./private-draft-cache";

interface ObservedAccess {
  readonly userId: string | null;
  readonly canAuthor: boolean;
}

function useObservedAccess(session: UserSession | null | undefined): ObservedAccess | undefined {
  return useMemo(
    () =>
      session === undefined
        ? undefined
        : {
            userId: session?.userId ?? null,
            canAuthor: session ? AUTHORING_ROLES.includes(session.role) : false,
          },
    [session],
  );
}

interface DraftCache {
  readonly client: QueryClient;
  readonly trpc: TRPCProxy;
}

// Read once, when the session first resolves: children have been querying
// since mount. With nothing to clear, unmounting the page would only mount
// everything a second time. Latched so that the cleanup cannot undo itself.
function useFoundDrafts(access: ObservedAccess | undefined, { client, trpc }: DraftCache) {
  const [latched, setLatched] = useState<boolean>();
  const found = latched ?? (access !== undefined && hasPrivateDraftQueries(client, trpc));
  if (access !== undefined && latched === undefined) setLatched(found);
  return found;
}

function losesAccess(
  access: ObservedAccess,
  settled: ObservedAccess | undefined,
  found: boolean,
): boolean {
  if (settled === undefined) return !access.canAuthor && found;
  return !access.canAuthor || access.userId !== settled.userId;
}

function clearCache(
  access: ObservedAccess,
  settled: ObservedAccess | undefined,
  { client, trpc }: DraftCache,
): Promise<unknown> {
  const samePerson = access.userId !== null && access.userId === settled?.userId;
  return settled === undefined || samePerson
    ? clearPrivateDraftCache(client, trpc, samePerson)
    : clearAccountCache(client, trpc);
}

/** Blocks old mounted state while an observed identity/entitlement loss clears its cache. */
export function usePrivateDraftCacheBoundary(session: UserSession | null | undefined): boolean {
  const client = useQueryClient();
  const trpc = useTRPC();
  const access = useObservedAccess(session);
  const [settled, setSettled] = useState<ObservedAccess>();
  const found = useFoundDrafts(access, { client, trpc });
  const changed =
    access !== undefined &&
    (access.userId !== settled?.userId || access.canAuthor !== settled.canAuthor);
  const clearing = changed && losesAccess(access, settled, found);

  useEffect(() => {
    if (!clearing) return;
    const cleanup = new AbortController();
    void clearCache(access, settled, { client, trpc }).then(() => {
      if (!cleanup.signal.aborted) setSettled(access);
    });
    return () => {
      cleanup.abort();
    };
  }, [access, changed, clearing, client, settled, trpc]);

  if (changed && !clearing) setSettled(access);
  return clearing;
}
