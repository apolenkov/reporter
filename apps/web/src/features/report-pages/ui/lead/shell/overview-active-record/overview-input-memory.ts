import type { SetStateAction } from "react";

function nextValue<Value>(
  action: SetStateAction<Value | null>,
  previous: Value | null,
): Value | null {
  return typeof action === "function"
    ? (action as (value: Value | null) => Value | null)(previous)
    : action;
}

function subscribeTo(listeners: Set<() => void>, listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function createOverviewInputMemory<Value>(): {
  snapshot: () => ReadonlyMap<string, Value>;
  read: (reportId: string) => Value | null;
  hasInput: () => boolean;
  some: (predicate: (value: Value) => boolean) => boolean;
  subscribe: (listener: () => void) => () => void;
  write: (reportId: string, action: SetStateAction<Value | null>) => void;
} {
  const store = { entries: new Map<string, Value>() };
  const listeners = new Set<() => void>();
  return {
    snapshot: () => store.entries,
    read: (reportId: string): Value | null => store.entries.get(reportId) ?? null,
    hasInput: () => store.entries.size > 0,
    some: (predicate: (value: Value) => boolean) => [...store.entries.values()].some(predicate),
    subscribe: (listener: () => void) => subscribeTo(listeners, listener),
    write: (reportId: string, action: SetStateAction<Value | null>) => {
      const previous = store.entries.get(reportId) ?? null;
      const next = nextValue(action, previous);
      if (Object.is(previous, next)) return;
      const values = new Map(store.entries);
      store.entries = values;
      if (next === null) values.delete(reportId);
      else values.set(reportId, next);
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}
