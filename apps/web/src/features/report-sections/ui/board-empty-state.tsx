"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";

interface BoardEmptyStateProps {
  readonly readOnly: boolean;
  readonly readOnlyLabel: string;
  readonly editableLabel: string;
  readonly addButton: ReactNode;
}

// Stand-alone "+ Add" — empty boards have no per-column headers to hang it on.
export function BoardEmptyState({
  readOnly,
  readOnlyLabel,
  editableLabel,
  addButton,
}: BoardEmptyStateProps): JSX.Element {
  if (readOnly) {
    return <EmptyState title={readOnlyLabel} />;
  }
  return <EmptyState title={editableLabel} action={addButton} />;
}
