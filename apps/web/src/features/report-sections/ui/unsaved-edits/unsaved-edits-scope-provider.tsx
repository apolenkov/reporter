"use client";

import { type JSX, type ReactNode, useState } from "react";

import {
  UnsavedEditsScopeContext,
  type VersionConflicts,
} from "../../model/autosave/unsaved-edits/unsaved-edits-scope";

/** Keeps the edits a version conflict dropped while the report view changes. */
export function UnsavedEditsScopeProvider({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const conflicts = useState<VersionConflicts>({});
  return (
    <UnsavedEditsScopeContext.Provider value={conflicts}>
      {children}
    </UnsavedEditsScopeContext.Provider>
  );
}
