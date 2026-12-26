"use client";

import { useEffect, useState } from "react";

import type { StatusOverviewItem } from "../../../model/status-overview-next-step/status-overview";

// A record the lead has just written is the one the eye has lost among the
// rows: it rests a second in the hover tone and is announced once.
const NEW_RECORD_FLASH_MS = 1200;

export function entryIdentity(item: StatusOverviewItem): string {
  return item.stableId ?? item.key;
}

/** The identity of the entry that just joined the list, until its flash ends. */
export function useNewEntryKey(
  entries: readonly { readonly item: StatusOverviewItem }[],
  enabled: boolean,
): string | null {
  const keys = entries.map((entry) => entryIdentity(entry.item));
  const [newKey, setNewKey] = useState<string | null>(null);
  const [seen, setSeen] = useState<readonly string[]>(keys);
  const added = keys.find((key) => !seen.includes(key));
  if (added !== undefined) {
    setSeen(keys);
    setNewKey(added);
  } else if (keys.length !== seen.length || keys.some((key, index) => seen[index] !== key)) {
    setSeen(keys);
  }
  useEffect(() => {
    if (!enabled || newKey === null) return;
    const timer = setTimeout(() => {
      setNewKey(null);
    }, NEW_RECORD_FLASH_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [enabled, newKey]);
  return enabled ? newKey : null;
}
