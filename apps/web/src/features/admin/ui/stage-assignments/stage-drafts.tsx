"use client";

import { createContext, type JSX, type ReactNode, useContext, useState } from "react";

function useDrafts() {
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  function change(key: string, required: boolean) {
    setPending((current) => {
      if (current.has(key) === required) return current;
      const next = new Set(current);
      if (required) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  return { pending, change };
}

// Pending checkboxes have no database row until the administrator chooses a lead.
const Drafts = createContext<ReturnType<typeof useDrafts> | null>(null);

export function StageDrafts({ children }: { readonly children: ReactNode }): JSX.Element {
  const drafts = useDrafts();
  return <Drafts.Provider value={drafts}>{children}</Drafts.Provider>;
}

export function useStageDraft(projectId: string): {
  has: (id: string) => boolean;
  set: (id: string, required: boolean) => void;
} {
  const shared = useContext(Drafts);
  const local = useDrafts();
  const { pending, change } = shared ?? local;
  return {
    has: (id: string) => pending.has(`${projectId}:${id}`),
    set: (id: string, required: boolean) => {
      change(`${projectId}:${id}`, required);
    },
  };
}
