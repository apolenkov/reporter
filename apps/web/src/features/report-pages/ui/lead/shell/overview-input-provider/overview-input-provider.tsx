"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { useSession } from "../../../../../../shared/lib/auth/session-provider";
import { isLeaveApproved } from "../../../../../../shared/lib/leave-guard/leave-guard";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { createOverviewInputMemory } from "../overview-active-record/overview-input-memory";
import {
  isPlanInputEdited,
  type OverviewPlanState,
} from "../overview-placement-confirmation/overview-plan-command";
import {
  isRecordInputEdited,
  type OverviewRecordState,
} from "../overview-record-state/overview-record-state";

function createMemory() {
  return {
    item: createOverviewInputMemory<OverviewItemDialogState>(),
    plan: createOverviewInputMemory<OverviewPlanState>(),
    record: createOverviewInputMemory<OverviewRecordState>(),
  };
}

const MemoryContext = createContext<ReturnType<typeof createMemory> | null>(null);

function usePendingInput(store: {
  readonly subscribe: (listener: () => void) => () => void;
  readonly hasInput: () => boolean;
}) {
  return useSyncExternalStore(store.subscribe, store.hasInput, () => false);
}

function useUnsavedInputGuard(memory: ReturnType<typeof createMemory>) {
  const itemPending = usePendingInput(memory.item);
  const planPending = usePendingInput(memory.plan);
  const recordPending = usePendingInput(memory.record);
  useEffect(() => {
    if (!itemPending && !planPending && !recordPending) return;
    // Retained input that still equals what its composer opened with has
    // nothing to lose, so unload is only blocked for edited input.
    const preventUnload = (event: BeforeUnloadEvent) => {
      if (isLeaveApproved()) return;
      if (
        memory.item.some((dialog) => dialog.draftStore.isDirty()) ||
        memory.plan.some(isPlanInputEdited) ||
        memory.record.some(isRecordInputEdited)
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", preventUnload);
    return () => {
      window.removeEventListener("beforeunload", preventUnload);
    };
  }, [itemPending, planPending, recordPending, memory]);
}

function SessionInputMemory({ children }: { readonly children: ReactNode }) {
  const [memory] = useState(createMemory);
  useUnsavedInputGuard(memory);
  return <MemoryContext.Provider value={memory}>{children}</MemoryContext.Provider>;
}

// The layout survives route changes; its keyed child never survives a user
// change. The session arriving after the first render is not a change: a new key
// then would mount the whole page again under the user's hands.
export function OverviewInputProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const [owner, setOwner] = useState({ userId, generation: 0 });
  if (owner.userId !== userId) {
    setOwner({
      userId,
      generation: owner.generation + (owner.userId === null ? 0 : 1),
    });
  }
  return <SessionInputMemory key={owner.generation}>{children}</SessionInputMemory>;
}

function useOverviewMemory<Kind extends "item" | "plan" | "record">(kind: Kind) {
  const shared = useContext(MemoryContext);
  const [local] = useState(createMemory);
  return (shared ?? local)[kind];
}

type RetainedOverviewValue<Kind extends "item" | "plan" | "record"> = Kind extends "item"
  ? OverviewItemDialogState
  : Kind extends "plan"
    ? OverviewPlanState
    : OverviewRecordState;

export function useRetainedOverviewState<Kind extends "item" | "plan" | "record">(
  kind: Kind,
  reportId: string,
): readonly [
  RetainedOverviewValue<Kind> | null,
  (action: React.SetStateAction<RetainedOverviewValue<Kind> | null>) => void,
] {
  const memory = useOverviewMemory(kind);
  type Value = RetainedOverviewValue<Kind>;
  const typed = memory as ReturnType<typeof createOverviewInputMemory<Value>>;
  const value = useSyncExternalStore(
    typed.subscribe,
    () => typed.read(reportId),
    () => null,
  );
  return [
    value,
    (action: React.SetStateAction<Value | null>) => {
      typed.write(reportId, action);
    },
  ] as const;
}

export type EntryMemory = ReturnType<typeof createOverviewInputMemory<OverviewItemDialogState>>;
export function useEntryMemory(): EntryMemory {
  return useOverviewMemory("item");
}
