"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Keys = ReadonlySet<string>;
type FoldUpdate = Keys | ((current: Keys) => Keys);

interface PhoneFolds {
  readonly collapsed: Keys;
  readonly setCollapsed: (update: FoldUpdate) => void;
}

// Nothing chosen yet, or the chosen card has left the report: the first card is open.
function openCard(chosen: string | null | undefined, keys: readonly string[]): string | null {
  if (chosen === null) return null;
  return chosen !== undefined && keys.includes(chosen) ? chosen : (keys[0] ?? null);
}

function foldedCards(open: string | null, keys: readonly string[]): Keys {
  return new Set(keys.filter((key) => key !== open));
}

function nextOpenCard(open: string | null, keys: readonly string[], update: FoldUpdate) {
  const current = foldedCards(open, keys);
  const next = typeof update === "function" ? update(current) : update;
  const opened = keys.find((key) => current.has(key) && !next.has(key));
  if (opened !== undefined) return opened;
  return open !== null && next.has(open) ? null : open;
}

// The same user/report key as desktop, but tab storage holds only the open card.
function restore(scope: string | null) {
  try {
    const saved = scope === null ? null : window.sessionStorage.getItem(scope);
    return { scope, chosen: saved === "" ? null : (saved ?? undefined) };
  } catch {
    // Storage may be blocked. The accordion still works for this visit.
    return { scope, chosen: undefined };
  }
}

export function usePhoneFolds(unitKeys: readonly string[], scope: string | null): PhoneFolds {
  const [choice, setChoice] = useState(() => restore(scope));
  if (choice.scope !== scope) setChoice(restore(scope));
  useEffect(() => {
    if (choice.scope === null || choice.chosen === undefined) return;
    try {
      window.sessionStorage.setItem(choice.scope, choice.chosen ?? "");
    } catch {
      // The in-memory selection remains usable.
    }
  }, [choice]);
  const keysRef = useRef(unitKeys);
  useEffect(() => {
    keysRef.current = unitKeys;
  }, [unitKeys]);
  // Stable: a link into a folded card is read once, not after every save.
  const setCollapsed = useCallback((update: FoldUpdate) => {
    const keys = keysRef.current;
    setChoice(({ scope, chosen }) => ({
      scope,
      chosen: nextOpenCard(openCard(chosen, keys), keys, update),
    }));
  }, []);
  return { collapsed: foldedCards(openCard(choice.chosen, unitKeys), unitKeys), setCollapsed };
}
