"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

// Lead form Record visibility: "mine" (default) vs "everyone" (co-owners read-only).
export type RecordVisibility = "mine" | "everyone";

const STORAGE_PREFIX = "leadRecordVisibility";

// Keyed by user AND reportId so "everyone" never bleeds across identities or reports.
function storageKey(userId: string | null, reportId: string | null): string | null {
  if (!userId || !reportId) return null;
  return `${STORAGE_PREFIX}:${userId}:${reportId}`;
}

function readStored(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore — persistence is best-effort and view-only.
  }
}

const subscribeToClient = () => () => undefined;

// False for the server render and hydration pass, then true in the browser;
// reading browser storage only after hydration avoids a mismatched first paint.
function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeToClient,
    () => true,
    () => false,
  );
}

interface ResolvedVisibility {
  key: string | null;
  value: string | null;
  read: boolean;
}

function resolveVisibility(key: string | null, enabled: boolean): ResolvedVisibility {
  return {
    key,
    value: enabled && key !== null ? readStored(key) : null,
    read: enabled,
  };
}

interface UseRecordVisibilityResult {
  visibility: RecordVisibility;
  // Full-content fetch must wait so it never races the pre-hydration "mine" default.
  hydrated: boolean;
  setVisibility: (next: RecordVisibility) => void;
}

// Key-bound resolved value; re-scoped during render (adjusting-state pattern)
// so a user/report change re-reads localStorage without an effect-driven
// cascading render. `hydrated` is false until the current key has resolved.
function useKeyBoundVisibility(currentKey: string | null, isClient: boolean) {
  const [resolved, setResolved] = useState<ResolvedVisibility>(() =>
    resolveVisibility(currentKey, isClient),
  );

  if (resolved.key !== currentKey) {
    setResolved(resolveVisibility(currentKey, isClient));
  } else if (isClient && !resolved.read) {
    setResolved(resolveVisibility(currentKey, true));
  }

  return { resolved, setResolved };
}

export function useRecordVisibility(
  userId: string | null,
  reportId: string | null,
): UseRecordVisibilityResult {
  const currentKey = storageKey(userId, reportId);
  const isClient = useIsClient();
  const { resolved, setResolved } = useKeyBoundVisibility(currentKey, isClient);

  const visibility = resolved.value === "everyone" ? "everyone" : "mine";
  const hydrated = isClient && currentKey !== null && resolved.key === currentKey && resolved.read;

  const setVisibility = useCallback(
    (next: RecordVisibility) => {
      if (currentKey) writeStored(currentKey, next);
      setResolved({ key: currentKey, value: next, read: true });
    },
    [currentKey, setResolved],
  );

  return { visibility, hydrated, setVisibility };
}
