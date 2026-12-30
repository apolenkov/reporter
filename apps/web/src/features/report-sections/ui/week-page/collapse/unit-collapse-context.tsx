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
import { usePhone } from "../../../../../shared/hooks/viewport/use-phone";
import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import { usePhoneFolds } from "./use-phone-folds";

type CollapsedKeys = ReadonlySet<string>;
type CollapseUpdate = CollapsedKeys | ((current: CollapsedKeys) => CollapsedKeys);

export interface UnitCollapseValue {
  readonly collapsed: CollapsedKeys;
  readonly setCollapsed: (update: CollapseUpdate) => void;
}

export const UnitCollapseContext = createContext<UnitCollapseValue | null>(null);
const none: CollapsedKeys = new Set();

// Ignore legacy browser-wide folds, which have no owner.
function useCollapseScope(): string | null {
  const userId = useContext(SessionContext)?.user?.id;
  if (!userId || typeof window === "undefined") return null;
  return `weeklyreport:week-collapsed:${encodeURIComponent(userId)}:${window.location.pathname}`;
}

function readStored(scope: string): CollapsedKeys {
  try {
    const raw = window.localStorage.getItem(scope);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return none;
    return new Set(parsed.filter((key): key is string => typeof key === "string"));
  } catch {
    // A full or blocked store loses only the memory of the choice, never a record.
    return none;
  }
}

function saveKeys(scope: string, next: CollapsedKeys): void {
  try {
    window.localStorage.setItem(scope, JSON.stringify([...next]));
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
  // `undefined` means "nothing read yet"; null means "no signed-in user", which keeps no memory.
  const holder: { keys: CollapsedKeys; scope: string | null | undefined } = {
    keys: none,
    scope: undefined,
  };
  const ensure = (scope: string | null) => {
    if (holder.scope === scope) return;
    // A new person on the same path resets the cache instead of reusing the last choice.
    holder.scope = scope;
    holder.keys = scope === null ? none : readStored(scope);
  };
  return {
    subscribe,
    getSnapshot: (scope: string | null) => {
      ensure(scope);
      return holder.keys;
    },
    getServerSnapshot: () => none,
    setCollapsed: (scope: string | null, update: CollapseUpdate) => {
      ensure(scope);
      const next = typeof update === "function" ? update(holder.keys) : update;
      if (next === holder.keys) return;
      holder.keys = next;
      if (scope !== null) saveKeys(scope, next);
      notify();
    },
  };
}

const store = createCollapseStore();

// The step bar and the cards read the same store of this person and report,
// even when the fold action sits outside the card provider.
function useCollapsedKeys(scope: string | null): CollapsedKeys {
  return useSyncExternalStore(
    store.subscribe,
    () => store.getSnapshot(scope),
    store.getServerSnapshot,
  );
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
 * folds them all, remembered per signed-in person between reloads.
 */
export function UnitCollapseProvider({
  unitKeys,
  children,
}: {
  /** The cards a phone opens one at a time. */
  readonly unitKeys: readonly string[];
  readonly children: ReactNode;
}): JSX.Element {
  const scope = useCollapseScope();
  const phone = usePhone();
  const phoneFolds = usePhoneFolds(unitKeys, scope);
  const collapsed = useCollapsedKeys(scope);
  const setCollapsed = useCallback(
    (update: CollapseUpdate) => {
      store.setCollapsed(scope, update);
    },
    [scope],
  );
  const folds = phone ? phoneFolds : { collapsed, setCollapsed };
  useExpandForLinks(folds.setCollapsed);
  return <UnitCollapseContext.Provider value={folds}>{children}</UnitCollapseContext.Provider>;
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
  const scope = useCollapseScope();
  const t = useTranslations("leadHeader");
  const collapsed = useCollapsedKeys(scope);
  if (unitKeys.length < 2) return null;
  const allCollapsed = unitKeys.every((key) => collapsed.has(key));
  return (
    <div className="ml-auto flex min-w-0 max-w-full justify-end max-md:hidden md:-mb-px">
      <Button
        type="button"
        variant="ghost"
        data-fold-all=""
        className="h-auto min-h-11 whitespace-normal text-compact text-muted-foreground"
        onClick={() => {
          store.setCollapsed(scope, allCollapsed ? none : new Set(unitKeys));
        }}
      >
        {t(allCollapsed ? "toolbar.expandAll" : "toolbar.collapseAll")}
      </Button>
    </div>
  );
}
