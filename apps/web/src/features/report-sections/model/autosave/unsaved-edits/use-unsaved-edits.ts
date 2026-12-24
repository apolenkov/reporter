"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../../i18n/provider";
import { useBeforeUnloadGuard } from "../autosave-effects";
import { type ConflictInput, createConflictInput } from "./conflict-input";
import { remainingEdit } from "./restore-unsaved-edit";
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

// The section whose conflict this view still has to announce. Mutation stays
// inside this store.
interface Announcement {
  readonly expect: (sectionId: string) => void;
  readonly pending: () => string | null;
  readonly clear: () => void;
}

function createAnnouncement(): Announcement {
  const held: { sectionId: string | null } = { sectionId: null };
  return {
    expect: (next) => {
      held.sectionId = next;
    },
    pending: () => held.sectionId,
    clear: () => {
      held.sectionId = null;
    },
  };
}

type SetConflicts = Dispatch<SetStateAction<VersionConflicts>>;

interface ReloadingConflict {
  readonly id: string;
  readonly version: number;
  readonly lost: readonly UnsavedEdit[];
}

function withPendingReload({ id, version, lost }: ReloadingConflict) {
  return (all: VersionConflicts): VersionConflicts => {
    const current = all[id];
    return {
      ...all,
      [id]: {
        edits: mergeEdits(current?.edits ?? NO_EDITS, lost),
        reload: { status: "pending", version },
        listed: current?.listed ?? false,
      },
    };
  };
}

function withReloadResult(id: string, version: number, result: ReloadResult) {
  return (all: VersionConflicts): VersionConflicts => {
    const current = all[id];
    // One conflict may reload twice; the first answer that arrived counts.
    if (!current || current.reload.status === "done") return all;
    return { ...all, [id]: { ...current, reload: { version, ...result } } };
  };
}

function useBeginConflict(
  input: ConflictInput,
  setConflicts: SetConflicts,
  announcement: Announcement,
): BeginConflict {
  return useCallback(() => {
    const id = input.sectionId();
    const version = input.version();
    const lost = input.lost();
    announcement.expect(id);
    setConflicts(withPendingReload({ id, version, lost }));
    return (result) => {
      setConflicts(withReloadResult(id, version, result));
    };
  }, [announcement, input, setConflicts]);
}

// A failure counts only until a newer version arrives in another way.
function outcomeAt(
  reload: VersionConflict["reload"],
  version: number,
): UnsavedEditsHandle["reload"] {
  if (reload.status === "failed") return version > reload.version ? "done" : "failed";
  return reload.status === "done" && version >= reload.version ? "done" : "pending";
}

// The reload has an effect once the draft took its version.
function reloadOutcome(
  conflict: VersionConflict | undefined,
  version: number,
): UnsavedEditsHandle["reload"] {
  if (!conflict) return "done";
  return outcomeAt(conflict.reload, version);
}

interface OpenConflict {
  readonly conflict: VersionConflict | undefined;
  readonly id: string;
  readonly open: readonly UnsavedEdit[];
}

// Until the newer version is here, the draft proves nothing: it may still hold
// the refused edit, which no save has taken and a refresh would lose.
function useOpenEdits(
  conflict: VersionConflict | undefined,
  draft: ReportSectionReadModel | null,
  reload: UnsavedEditsHandle["reload"],
): readonly UnsavedEdit[] {
  return useMemo(() => {
    if (!conflict || !draft) return NO_EDITS;
    if (reload !== "done") return conflict.edits;
    return conflict.edits.flatMap((edit) => remainingEdit(draft, edit) ?? []);
  }, [conflict, draft, reload]);
}

function useListedEdits({
  conflict,
  id,
  open,
  visible,
  setConflicts,
}: OpenConflict & { readonly visible: boolean; readonly setConflicts: SetConflicts }): void {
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
}

function isStillAwaited(announced: string, id: string, reloading: boolean): boolean {
  return announced === id && reloading;
}

function reloadMessageKey(reload: UnsavedEditsHandle["reload"]) {
  return reload === "failed"
    ? "toasts.sectionChangedReloadFailed"
    : "toasts.sectionChangedReloaded";
}

function useConflictAnnouncement({
  conflict,
  id,
  open,
  reload,
  announcement,
  t,
}: OpenConflict & {
  readonly reload: UnsavedEditsHandle["reload"];
  readonly announcement: Announcement;
  readonly t: ReturnType<typeof useTranslations<"leadHeader">>;
}): void {
  useEffect(() => {
    const announced = announcement.pending();
    if (announced === null) return;
    if (isStillAwaited(announced, id, !conflict || reload === "pending")) return;
    announcement.clear();
    if (announced === id && open.length === 0) toast.error(t(reloadMessageKey(reload)));
  }, [announcement, conflict, id, open, reload, t]);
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
  const [announcement] = useState(createAnnouncement);
  const begin = useBeginConflict(input, setConflicts, announcement);
  const id = draft?.reportSectionId ?? "";
  const conflict = conflicts[id];
  const reload = reloadOutcome(conflict, version);
  const open = useOpenEdits(conflict, draft, reload);
  const visible = open.length > 0 && (reload !== "pending" || conflict?.listed === true);

  useEffect(() => {
    input.observeDraft(draft, version);
  }, [draft, input, version]);
  useBeforeUnloadGuard(open.length > 0);
  useListedEdits({ conflict, id, open, visible, setConflicts });
  useConflictAnnouncement({ conflict, id, open, reload, announcement, t });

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
