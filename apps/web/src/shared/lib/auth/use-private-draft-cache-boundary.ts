"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AUTHORING_ROLES, type UserSession } from "@weeklyreport/shared";
import { useEffect, useMemo, useState } from "react";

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

/** Blocks old mounted state while an observed identity/entitlement loss clears its cache. */
export function usePrivateDraftCacheBoundary(session: UserSession | null | undefined): boolean {
  const client = useQueryClient();
  const trpc = useTRPC();
  const access = useMemo(
    () =>
      session === undefined
        ? undefined
        : {
            userId: session?.userId ?? null,
            canAuthor: session ? AUTHORING_ROLES.includes(session.role) : false,
          },
    [session],
  );
  const [settled, setSettled] = useState<ObservedAccess>();
  // Read once, when the session first resolves: children have been querying
  // since mount. With nothing to clear, unmounting the page would only mount
  // everything a second time. Latched so that the cleanup cannot undo itself.
  const [latched, setLatched] = useState<boolean>();
  const found = latched ?? (access !== undefined && hasPrivateDraftQueries(client, trpc));
  if (access !== undefined && latched === undefined) setLatched(found);
  const changed =
    access !== undefined &&
    (access.userId !== settled?.userId || access.canAuthor !== settled.canAuthor);
  const clearing =
    changed &&
    (settled === undefined
      ? !access.canAuthor && found
      : !access.canAuthor || access.userId !== settled.userId);

  useEffect(() => {
    if (!clearing) return;
    const cleanup = new AbortController();
    const samePerson = access.userId !== null && access.userId === settled?.userId;
    const cleared =
      settled === undefined || samePerson
        ? clearPrivateDraftCache(client, trpc, samePerson)
        : clearAccountCache(client, trpc);
    void cleared.then(() => {
      if (!cleanup.signal.aborted) setSettled(access);
    });
    return () => {
      cleanup.abort();
    };
  }, [access, changed, clearing, client, settled, trpc]);

  if (changed && !clearing) setSettled(access);
  return clearing;
}
