"use client";

import { useCallback, useState } from "react";

export interface KeyedNotes<K extends string> {
  readonly activeId: K | null;
  readonly note: string;
  readonly noteFor: (id: K) => string;
  readonly start: (id: K) => void;
  readonly cancel: () => void;
  readonly setNote: (next: string) => void;
  readonly clear: (id: K) => void;
}

// One open form keyed by request id while each key keeps its own draft note.
export function useKeyedNotes<K extends string>(): KeyedNotes<K> {
  const [activeId, setActiveId] = useState<K | null>(null);
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({});

  const note = activeId === null ? "" : (notes[activeId] ?? "");
  const noteFor = useCallback((id: K) => notes[id] ?? "", [notes]);
  const start = useCallback((id: K) => {
    setActiveId(id);
  }, []);
  const cancel = useCallback(() => {
    setActiveId(null);
  }, []);
  const setNote = useCallback(
    (next: string) => {
      if (activeId === null) return;
      setNotes((current) => ({ ...current, [activeId]: next }));
    },
    [activeId],
  );
  const clear = useCallback((id: K) => {
    setNotes((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)),
    );
    setActiveId((current) => (current === id ? null : current));
  }, []);

  return { activeId, note, noteFor, start, cancel, setNote, clear };
}
