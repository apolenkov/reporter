"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  createContext,
  type JSX,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";

import { useTranslations } from "../../../../../i18n/provider";

type CollapsedKeys = ReadonlySet<string>;
type CollapseUpdate = CollapsedKeys | ((current: CollapsedKeys) => CollapsedKeys);

interface UnitCollapseValue {
  readonly collapsed: CollapsedKeys;
  readonly setCollapsed: (update: CollapseUpdate) => void;
}

const UnitCollapseContext = createContext<UnitCollapseValue | null>(null);
const none: CollapsedKeys = new Set();

// One browser's choice of collapsed cards, per person and report: the path
// carries the report, the browser profile carries the person.
function storageKey(): string {
  return `weeklyreport:week-collapsed:${window.location.pathname}`;
}

function readStored(): CollapsedKeys {
  try {
    const raw = window.localStorage.getItem(storageKey());
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return none;
    return new Set(parsed.filter((key): key is string => typeof key === "string"));
  } catch {
    // A full or blocked store loses only the memory of the choice, never a record.
    return none;
  }
}

function saveKeys(next: CollapsedKeys): void {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify([...next]));
  } catch {
    // The choice is lost on the next reload; the report itself is untouched.
  }
}

function createListeners() {
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify: () => {
      for (const listener of listeners) listener();
    },
  };
}

function createCollapseStore() {
  const { subscribe, notify } = createListeners();
  const holder: { keys: CollapsedKeys; scope: string | null } = { keys: none, scope: null };
  const ensure = () => {
    const scope = storageKey();
    if (holder.scope === scope) return;
    holder.scope = scope;
    holder.keys = readStored();
  };
  return {
    subscribe,
    getSnapshot: () => {
      ensure();
      return holder.keys;
    },
    getServerSnapshot: () => none,
    setCollapsed: (update: CollapseUpdate) => {
      ensure();
      const next = typeof update === "function" ? update(holder.keys) : update;
      if (next === holder.keys) return;
      holder.keys = next;
      saveKeys(next);
      notify();
    },
  };
}

const store = createCollapseStore();

// The step bar and the cards read the same per-week store, even when
// the fold action sits outside the card provider.
function useCollapsedKeys(): CollapsedKeys {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

function hashTargetId(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/** A link into a collapsed card expands that card before the anchor is read. */
function useExpandForLinks(setCollapsed: (update: CollapseUpdate) => void): void {
  useEffect(() => {
    const expandForTarget = () => {
      const id = hashTargetId();
      const card = id === "" ? null : document.getElementById(id)?.closest("article[id]");
      if (!(card instanceof HTMLElement) || !card.id) return;
      setCollapsed((current) => {
        if (!current.has(card.id)) return current;
        const next = new Set(current);
        next.delete(card.id);
        return next;
      });
      requestAnimationFrame(() => {
        document.getElementById(hashTargetId())?.scrollIntoView({ block: "nearest" });
      });
    };
    window.addEventListener("hashchange", expandForTarget);
    queueMicrotask(expandForTarget);
    return () => {
      window.removeEventListener("hashchange", expandForTarget);
    };
  }, [setCollapsed]);
}

/**
 * The collapsed cards of one lead week, shared by every card so one command
 * folds them all, remembered between reloads.
 */
export function UnitCollapseProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  const collapsed = useCollapsedKeys();
  useExpandForLinks(store.setCollapsed);
  return (
    <UnitCollapseContext.Provider value={{ collapsed, setCollapsed: store.setCollapsed }}>
      {children}
    </UnitCollapseContext.Provider>
  );
}

interface UnitCollapseState {
  readonly collapsed: boolean;
  readonly setCollapsed: (value: boolean) => void;
}

/** The fold of one card: the week page shares it, every other screen keeps a local one. */
export function useUnitCollapse(unitKey: string, local: UnitCollapseState): UnitCollapseState {
  const shared = useContext(UnitCollapseContext);
  const setShared = useCallback(
    (value: boolean) => {
      shared?.setCollapsed((current) => {
        if (current.has(unitKey) === value) return current;
        const next = new Set(current);
        if (value) next.add(unitKey);
        else next.delete(unitKey);
        return next;
      });
    },
    [shared, unitKey],
  );
  if (!shared) return local;
  return { collapsed: shared.collapsed.has(unitKey), setCollapsed: setShared };
}

/** One button over the cards that folds them all and opens them all again. */
export function UnitCollapseAll({
  unitKeys,
}: {
  readonly unitKeys: readonly string[];
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  const collapsed = useCollapsedKeys();
  if (unitKeys.length < 2) return null;
  const allCollapsed = unitKeys.every((key) => collapsed.has(key));
  return (
    <div className="ml-auto flex min-w-0 max-w-full justify-end md:-mb-px">
      <Button
        type="button"
        variant="ghost"
        data-fold-all=""
        className="h-auto min-h-11 whitespace-normal text-compact text-muted-foreground"
        onClick={() => {
          store.setCollapsed(allCollapsed ? none : new Set(unitKeys));
        }}
      >
        {t(allCollapsed ? "toolbar.expandAll" : "toolbar.collapseAll")}
      </Button>
    </div>
  );
}
