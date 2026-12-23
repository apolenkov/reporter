"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../../i18n/provider";
import type { DraftPatch } from "../../lead-form/draft/lead-form-draft-patch";
import { useBeforeUnloadGuard } from "../autosave-effects";
import { type ConflictInput, createConflictInput } from "./conflict-input";
import { canRestoreEdit, isRecordMissing, remainingEdit } from "./restore-unsaved-edit";
import { mergeEdits, type UnsavedEdit } from "./unsaved-edit";
import {
  useVersionConflictsState,
  type VersionConflict,
  type VersionConflicts,
} from "./unsaved-edits-scope";

type ReloadResult =
  { readonly status: "done"; readonly version: number } | { readonly status: "failed" };

/** Records what the newer section is about to replace; the result ends the reload. */
export type BeginConflict = () => (result: ReloadResult) => void;

export interface UnsavedEditEntry {
  readonly edit: UnsavedEdit;
  readonly origin: "created" | "changed" | "deleted" | "missing";
  readonly canRestore: boolean;
}

export interface UnsavedEditsHandle {
  /** The current section; it names the parents of the listed records. */
  readonly section: ReportSectionReadModel;
  readonly entries: readonly UnsavedEditEntry[];
  readonly reload: "pending" | "done" | "failed";
  readonly restore: (edit: UnsavedEdit) => void;
  readonly loadAgain: () => void;
  readonly close: () => void;
}

export interface DraftConflict {
  readonly input: ConflictInput;
  readonly begin: BeginConflict;
  readonly open: readonly UnsavedEdit[];
  readonly reload: UnsavedEditsHandle["reload"];
  readonly visible: boolean;
  readonly close: () => void;
}

const NO_EDITS: readonly UnsavedEdit[] = [];

function useBeginConflict(
  input: ConflictInput,
  setConflicts: Dispatch<SetStateAction<VersionConflicts>>,
  announcingRef: RefObject<string | null>,
): BeginConflict {
  return useCallback(() => {
    const id = input.sectionId();
    const version = input.version();
    const lost = input.lost();
    announcingRef.current = id;
    setConflicts((all) => {
      const current = all[id];
      return {
        ...all,
        [id]: {
          edits: mergeEdits(current?.edits ?? NO_EDITS, lost),
          reload: { status: "pending", version },
          listed: current?.listed ?? false,
        },
      };
    });
    return (result) => {
      setConflicts((all) => {
        const current = all[id];
        // One conflict may reload twice; the first answer that arrived counts.
        if (!current || current.reload.status === "done") return all;
        return { ...all, [id]: { ...current, reload: { version, ...result } } };
      });
    };
  }, [announcingRef, input, setConflicts]);
}

// The reload has an effect once the draft took its version. A failure counts
// only until a newer version arrives in another way.
function reloadOutcome(
  conflict: VersionConflict | undefined,
  version: number,
): UnsavedEditsHandle["reload"] {
  if (!conflict) return "done";
  const { reload } = conflict;
  if (reload.status === "failed") return version > reload.version ? "done" : "failed";
  return reload.status === "done" && version >= reload.version ? "done" : "pending";
}

// Keeps what a version conflict took out of the draft. An edit leaves the list
// as soon as the draft holds it again. With nothing left to list, one short
// message is enough; otherwise the list itself tells about the conflict.
export function useDraftConflict(
  draft: ReportSectionReadModel | null,
  version: number,
): DraftConflict {
  const t = useTranslations("leadHeader");
  const [conflicts, setConflicts] = useVersionConflictsState();
  const [input] = useState(createConflictInput);
  // Another view of the same report may share the list; only the one that met
  // the conflict announces it.
  const announcingRef = useRef<string | null>(null);
  const begin = useBeginConflict(input, setConflicts, announcingRef);
  const id = draft?.reportSectionId ?? "";
  const conflict = conflicts[id];
  const reload = reloadOutcome(conflict, version);
  // Until the newer version is here, the draft proves nothing: it may still hold
  // the refused edit, which no save has taken and a refresh would lose.
  const open = useMemo(() => {
    if (!conflict || !draft) return NO_EDITS;
    if (reload !== "done") return conflict.edits;
    return conflict.edits.flatMap((edit) => remainingEdit(draft, edit) ?? []);
  }, [conflict, draft, reload]);
  const visible = open.length > 0 && (reload !== "pending" || conflict?.listed === true);

  useEffect(() => {
    input.observeDraft(draft, version);
  }, [draft, input, version]);
  useBeforeUnloadGuard(open.length > 0);

  useEffect(() => {
    if (!conflict) return;
    const settled =
      open.length === conflict.edits.length &&
      open.every((edit, index) => edit === conflict.edits[index]);
    if (settled && conflict.listed === visible) return;
    setConflicts((all) =>
      all[id] === conflict ? { ...all, [id]: { ...conflict, edits: open, listed: visible } } : all,
    );
  }, [conflict, id, open, setConflicts, visible]);

  useEffect(() => {
    if (announcingRef.current === null) return;
    if (announcingRef.current === id && (!conflict || reload === "pending")) return;
    const announce = announcingRef.current === id && open.length === 0;
    announcingRef.current = null;
    if (announce)
      toast.error(
        t(
          reload === "failed"
            ? "toasts.sectionChangedReloadFailed"
            : "toasts.sectionChangedReloaded",
        ),
      );
  }, [conflict, id, open, reload, t]);

  const close = useCallback(() => {
    setConflicts((all) => ({ ...all, [id]: undefined }));
  }, [id, setConflicts]);
  return { input, begin, open, reload, visible, close };
}

// The draft starts from the section whose version it accepted.
export function useConflictBaseline({
  input,
  serverSection,
  version,
  recoveryOpen,
}: {
  readonly input: ConflictInput;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly version: number;
  readonly recoveryOpen: boolean;
}): void {
  useEffect(() => {
    if (serverSection?.version === version) input.rebase(serverSection);
  }, [input, serverSection, version]);
  useEffect(() => {
    input.observeRecovery(recoveryOpen);
  }, [input, recoveryOpen]);
}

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
  const { input, open, reload, visible, close } = conflict;
  const writes = useClaimedWrites({ input, apply: applyPatch, savePersisted });
  const { apply } = writes;
  const unsavedEdits = useMemo((): UnsavedEditsHandle | null => {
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
  return { ...writes, unsavedEdits };
}

function editOrigin(
  section: ReportSectionReadModel,
  edit: UnsavedEdit,
): UnsavedEditEntry["origin"] {
  if (isRecordMissing(section, edit)) return "missing";
  return edit.kind === "product" ? "changed" : edit.change.kind;
}
