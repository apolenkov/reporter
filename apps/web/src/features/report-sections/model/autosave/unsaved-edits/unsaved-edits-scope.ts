"use client";

import { createContext, type Dispatch, type SetStateAction, useContext, useState } from "react";

import type { UnsavedEdit } from "./unsaved-edit";

export interface VersionConflict {
  readonly edits: readonly UnsavedEdit[];
  // "done" names the version the reload brought; "failed" the one it left.
  readonly reload: {
    readonly status: "pending" | "done" | "failed";
    readonly version: number;
  };
  /** The author has seen the list, so a repeated reload must not hide it. */
  readonly listed: boolean;
}

/** Conflicts by report section: one section never shows the edits of another. */
export type VersionConflicts = Readonly<Partial<Record<string, VersionConflict>>>;

type VersionConflictsState = readonly [
  VersionConflicts,
  Dispatch<SetStateAction<VersionConflicts>>,
];

// The report page owns the list: switching between Overview and the editor
// remounts the draft hooks, and the unsaved edits must outlive that.
export const UnsavedEditsScopeContext = createContext<VersionConflictsState | null>(null);

export function useVersionConflictsState(): VersionConflictsState {
  const local = useState<VersionConflicts>({});
  return useContext(UnsavedEditsScopeContext) ?? local;
}
