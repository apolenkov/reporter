"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useCallback, useMemo } from "react";

import type { DraftPatch } from "../../lead-form/draft/lead-form-draft-patch";
import type { ConflictInput } from "./conflict-input";
import { canRestoreEdit, isRecordMissing } from "./restore-unsaved-edit";
import type { UnsavedEdit } from "./unsaved-edit";
import type { DraftConflict, UnsavedEditEntry, UnsavedEditsHandle } from "./use-unsaved-edits";

// A record editor saves its own patch and keeps the input if the save is
// refused; the claim tells which edits that editor already holds.
function useClaimedWrites<Patch, Saved>({
  input,
  apply,
  savePersisted,
}: {
  readonly input: ConflictInput;
  readonly apply: (patch: Patch) => void;
  readonly savePersisted: (token: string) => Saved;
}): {
  readonly apply: (patch: Patch) => void;
  readonly savePersisted: (token: string) => Saved;
} {
  const applyNoted = useCallback(
    (patch: Patch) => {
      input.notePatch();
      apply(patch);
    },
    [apply, input],
  );
  const saveClaimed = useCallback(
    (token: string) => {
      input.claimPatch();
      return savePersisted(token);
    },
    [input, savePersisted],
  );
  return { apply: applyNoted, savePersisted: saveClaimed };
}

interface DraftWrites<Saved> {
  readonly apply: (patch: DraftPatch) => void;
  readonly savePersisted: (token: string) => Saved;
  /** The author's edits a newer version replaced; null when there are none. */
  readonly unsavedEdits: UnsavedEditsHandle | null;
}

interface UnsavedEditsSource {
  readonly conflict: DraftConflict;
  readonly draft: ReportSectionReadModel | null;
  readonly readOnly: boolean;
  readonly apply: (patch: DraftPatch) => void;
  readonly loadAgain: () => void;
}

function editOrigin(
  section: ReportSectionReadModel,
  edit: UnsavedEdit,
): UnsavedEditEntry["origin"] {
  if (isRecordMissing(section, edit)) return "missing";
  return edit.kind === "product" ? "changed" : edit.change.kind;
}

function useUnsavedEditsHandle({
  conflict,
  draft,
  readOnly,
  apply,
  loadAgain,
}: UnsavedEditsSource): UnsavedEditsHandle | null {
  const { open, reload, visible, close } = conflict;
  return useMemo((): UnsavedEditsHandle | null => {
    if (!visible || !draft) return null;
    return {
      section: draft,
      entries: open.map((edit) => ({
        edit,
        origin: editOrigin(draft, edit),
        canRestore: !readOnly && reload === "done" && canRestoreEdit(draft, edit),
      })),
      reload,
      restore: (edit) => {
        apply({ kind: "restore-edit", edit });
      },
      loadAgain,
      close,
    };
  }, [apply, close, draft, loadAgain, open, readOnly, reload, visible]);
}

/** The draft writes a conflict has to know about, and the list it leaves. */
export function useConflictAwareWrites<Saved>({
  conflict,
  draft,
  readOnly,
  apply: applyPatch,
  savePersisted,
  loadAgain,
}: {
  readonly conflict: DraftConflict;
  readonly draft: ReportSectionReadModel | null;
  readonly readOnly: boolean;
  readonly apply: (patch: DraftPatch) => void;
  readonly savePersisted: (token: string) => Saved;
  readonly loadAgain: () => void;
}): DraftWrites<Saved> {
  const { input } = conflict;
  const writes = useClaimedWrites({ input, apply: applyPatch, savePersisted });
  const { apply } = writes;
  const unsavedEdits = useUnsavedEditsHandle({ conflict, draft, readOnly, apply, loadAgain });
  return { ...writes, unsavedEdits };
}
