"use client";
import type { RefObject } from "react";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../../../i18n/provider";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export const SETTLE_MS = 15_000;
interface Waiter {
  readonly check: () => void;
  readonly cancel: () => void;
}

type Predicate = (ready: ReadyEditor) => boolean;

interface SettleQueue {
  readonly latest: RefObject<ReadyEditor | null>;
  readonly waiters: RefObject<Set<Waiter>>;
}

function awaitEditor(
  { latest, waiters }: SettleQueue,
  predicate: Predicate,
  timeoutMs: number,
): Promise<ReadyEditor | null> {
  return new Promise((resolve) => {
    const finish = (value: ReadyEditor | null) => {
      clearTimeout(timer);
      waiters.current.delete(waiter);
      resolve(value);
    };
    const waiter: Waiter = {
      check: () => {
        const ready = latest.current;
        if (ready !== null && predicate(ready)) finish(ready);
      },
      cancel: () => {
        finish(null);
      },
    };
    const timer = setTimeout(() => {
      finish(null);
    }, timeoutMs);
    waiters.current.add(waiter);
    waiter.check();
  });
}

// Every commit re-checks the waiters; unmount cancels the ones still pending.
function useWaiterChecks(editor: ReadyEditor | null, queue: SettleQueue): void {
  const { latest: latestRef, waiters: waitersRef } = queue;
  useEffect(() => {
    latestRef.current = editor;
    for (const waiter of [...waitersRef.current]) waiter.check();
  });
  useEffect(() => {
    const pending = waitersRef.current;
    return () => {
      for (const waiter of [...pending]) waiter.cancel();
    };
  }, [waitersRef]);
}

interface EditorSettle {
  until: (predicate: Predicate, timeoutMs?: number) => Promise<ReadyEditor | null>;
  whenIdle: (action: (ready: ReadyEditor) => void) => void;
  latest: RefObject<ReadyEditor | null>;
}

// Runs now when no outcome command is in flight, otherwise right after it.
function runWhenIdle(
  { latest, until }: Pick<EditorSettle, "latest" | "until">,
  action: (ready: ReadyEditor) => void,
  onTimeout: () => void,
): void {
  const ready = latest.current;
  if (ready !== null && !ready.outcomes.pending) {
    action(ready);
    return;
  }
  void until((next) => !next.outcomes.pending).then((next) => {
    if (next) action(next);
    else onTimeout();
  });
}

/**
 * Lets an action wait for the editor to reach a state instead of being dropped
 * while an outcome command or a save is in flight. `until` resolves with the
 * first committed editor that satisfies the predicate, or null on timeout or
 * unmount, so a caller can always report what did not happen.
 */
export function useEditorSettle(editor: ReadyEditor | null): EditorSettle {
  const t = useTranslations("leadErrors");
  const latest = useRef(editor);
  const waiters = useRef(new Set<Waiter>());
  useWaiterChecks(editor, { latest, waiters });
  const until = useCallback(
    (predicate: Predicate, timeoutMs: number = SETTLE_MS) =>
      awaitEditor({ latest, waiters }, predicate, timeoutMs),
    [],
  );
  const whenIdle = useCallback(
    (action: (ready: ReadyEditor) => void): void => {
      runWhenIdle({ latest, until }, action, () => {
        toast.error(t("overview.waitCurrentUpdate"));
      });
    },
    [t, until],
  );
  return { until, whenIdle, latest };
}
